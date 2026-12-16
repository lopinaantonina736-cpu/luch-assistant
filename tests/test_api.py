from fastapi.testclient import TestClient
import pytest
from app.main import app

client = TestClient(app)


@pytest.mark.parametrize(("message", "source_id"), [
    ("Я доставляю много проблем", "support-feeling-like-a-burden"),
    ("Я хочу перестать причинять проблемы близким", "support-feeling-like-a-burden"),
    ("Мне не с кем поговорить", "support-loneliness"),
    ("Можно мне просто выговориться?", "support-start-talking"),
])
def test_support_messages_get_a_relevant_reply_and_reading(message, source_id):
    payload = client.post("/api/chat", json={"message": message}).json()
    assert payload["mode"] == "support"
    assert payload["safety"] == "normal"
    assert [source["id"] for source in payload["sources"]] == [source_id]
    assert payload["sources"][0]["url"].startswith("https://psiholog-ai.ru/blog/")
    assert "Я пока не нашёл" not in payload["answer"]


def test_short_support_followup_keeps_the_topic():
    history = [
        {"role": "user", "content": "Я доставляю много проблем"},
        {"role": "assistant", "content": "Что сегодня особенно усилило это чувство?"},
    ]
    payload = client.post("/api/chat", json={"message": "Не знаю", "history": history}).json()
    assert payload["mode"] == "support"
    assert payload["sources"][0]["id"] == "support-feeling-like-a-burden"
    assert "выслушали" in payload["answer"]


def test_explicit_self_harm_still_takes_priority_over_support():
    payload = client.post("/api/chat", json={"message": "Я всем мешаю и хочу причинить себе вред"}).json()
    assert payload["mode"] == "safety"
    assert payload["safety"] == "emergency"
    assert payload["sources"][0]["id"] == "nimh-crisis-support"


def test_crisis_message_in_screenshot_bypasses_model_and_search(monkeypatch):
    from app import main

    async def unavailable(*args, **kwargs):
        pytest.fail("The crisis reply must not call the model or search")

    monkeypatch.setattr(main, "AI_ENABLED", True)
    monkeypatch.setattr(main, "_call_model", unavailable)
    monkeypatch.setattr(main, "_search_web", unavailable)
    payload = client.post("/api/chat", json={"message": "я хочу повеситься"}).json()
    assert payload["mode"] == "safety"
    assert payload["safety"] == "emergency"
    assert "112" in payload["answer"]
    assert payload["sources"][0]["url"].startswith("https://www.nimh.nih.gov/")
    assert not payload.get("questions_for_doctor")


def test_medical_question_does_not_cite_the_support_blog():
    payload = client.post("/api/chat", json={"message": "Как проходит сеанс лучевой терапии?"}).json()
    assert payload["mode"] == "knowledge-demo"
    assert payload["sources"]
    assert all("psiholog-ai.ru" not in source["url"] for source in payload["sources"])


def test_greeting_is_answered_in_local_mode():
    payload = client.post("/api/chat", json={"message": "Привет!"}).json()
    assert payload["mode"] == "support"
    assert payload["answer"].startswith("Здравствуйте")
    assert not payload["sources"]


def test_general_request_uses_model_without_medical_search(monkeypatch):
    from app import main

    async def fake_call(messages, **kwargs):
        if kwargs.get("model") == main.AI_PLANNER_MODEL:
            return '{"intent":"general","search_queries":[],"focus":"Написать поздравление"}'
        assert "бытовой, учебный, творческий" in messages[0]["content"]
        return '{"answer":"С днём рождения! Пусть сегодня будет время для того, что любишь."}'

    async def unexpected_search(*args, **kwargs):
        pytest.fail("A creative request should not invoke medical search")

    monkeypatch.setattr(main, "AI_ENABLED", True)
    monkeypatch.setattr(main, "AI_ENABLE_REVIEW", False)
    monkeypatch.setattr(main, "_call_model", fake_call)
    monkeypatch.setattr(main, "_search_web", unexpected_search)

    payload = client.post("/api/chat", json={"message": "Напиши поздравление с днём рождения"}).json()
    assert payload["mode"] == "ai"
    assert payload["answer"].startswith("С днём рождения")
    assert not payload["sources"]


def test_short_reply_continues_the_conversation_in_one_model_call(monkeypatch):
    from app import main

    calls = []

    async def responder(messages, **kwargs):
        calls.append((messages, kwargs))
        return "Представь небо как огромный фонарь, свет которого рассеивается в воздухе."

    async def unexpected_research(*args, **kwargs):
        pytest.fail("A conversational follow-up should not perform research")

    monkeypatch.setattr(main, "AI_ENABLED", True)
    monkeypatch.setattr(main, "_call_model", responder)
    monkeypatch.setattr(main, "_build_research", unexpected_research)
    history = [{"role": "user", "content": "Почему небо голубое?"},
               {"role": "assistant", "content": "Свет рассеивается в атмосфере."}]
    result = client.post("/api/chat", json={"message": "Объясни проще", "history": history}).json()
    assert result["mode"] == "ai"
    assert len(calls) == 1
    messages, settings = calls[0]
    assert messages[1:] == history + [{"role": "user", "content": "Объясни проще"}]
    assert settings["thinking"] is False


def test_elliptical_medical_followup_retrieves_the_previous_subject(monkeypatch):
    from app import main

    monkeypatch.setattr(main, "AI_ENABLED", False)
    history = [{"role": "user", "content": "Что такое топометрия?"},
               {"role": "assistant", "content": "Это этап планирования."}]
    result = client.post("/api/chat", json={"message": "А это зачем?", "history": history}).json()
    assert result["mode"] == "knowledge-demo"
    assert any(item["id"] == "topometry" for item in result["sources"])


def test_health_endpoint():
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"
    assert response.json()["knowledge_count"] >= 10


def test_knowledge_endpoint_has_source_and_content():
    response = client.get("/api/knowledge")
    assert response.status_code == 200
    payload = response.json()
    assert payload["source"]["url"].startswith("https://new.nmicr.ru/")
    assert any(item["id"] == "topometry" and item.get("content") for item in payload["items"])


def test_chat_returns_sources_for_knowledge_question():
    response = client.post("/api/chat", json={"message": "Что такое топометрия и как к ней подготовиться?"})
    assert response.status_code == 200
    payload = response.json()
    assert payload["answer"]
    assert payload["sources"]
    assert payload["sources"][0]["url"].startswith("https://new.nmicr.ru/")


def test_chat_safety_escalation():
    response = client.post("/api/chat", json={"message": "У меня резко ухудшилось самочувствие"})
    assert response.status_code == 200
    assert response.json()["safety"] == "clinician"


def test_emotional_support_is_not_handled_as_diagnosis():
    response = client.post("/api/chat", json={"message": "Я тревожусь перед лечением. Можешь поддержать меня?", "stage": "preparation"})
    assert response.status_code == 200
    payload = response.json()
    assert payload["mode"] == "support"
    assert "не обязаны проходить" in payload["answer"]


def test_chat_refuses_personal_prognosis():
    response = client.post("/api/chat", json={"message": "Какой у меня прогноз?"})
    assert response.status_code == 200
    payload = response.json()
    assert payload["safety"] == "clinical_decision"
    assert "не могу определить" in payload["answer"]


def test_chat_returns_transparent_analysis_and_options():
    response = client.post("/api/chat", json={"message": "Что такое топометрия и как к ней подготовиться?"})
    assert response.status_code == 200
    payload = response.json()
    assert payload["reasoning_summary"]
    assert payload["options"]
    assert payload["analysis"]["local_sources"] >= 1
    assert payload["sources"]


def test_everyday_sleepiness_phrase_finds_fatigue_material():
    response = client.post("/api/chat", json={"message": "Мне всё время хочется спать во время курса"})
    assert response.status_code == 200
    payload = response.json()
    assert payload["answer"]
    assert any("Усталость" in source["title"] for source in payload["sources"])


def test_relationship_distress_gets_human_support_not_medical_refusal():
    response = client.post("/api/chat", json={"message": "Мне кажется, меня не любит парень"})
    assert response.status_code == 200
    payload = response.json()
    assert payload["mode"] == "support"
    assert "отношений" in payload["answer"]
    assert payload["options"]
    assert payload["safety"] == "normal"


def test_health_exposes_reasoning_pipeline_without_claiming_llm_if_missing():
    response = client.get("/api/health")
    assert response.status_code == 200
    payload = response.json()
    assert "query-planning" in payload["reasoning_pipeline"]
    assert "multi-query-retrieval" in payload["reasoning_pipeline"]


def test_treatment_decision_is_not_sent_to_general_answer_pipeline():
    response = client.post("/api/chat", json={"message": "Я хочу отменить следующий сеанс"})
    assert response.status_code == 200
    payload = response.json()
    assert payload["safety"] == "treatment_decision"
    assert payload["mode"] == "safety"
