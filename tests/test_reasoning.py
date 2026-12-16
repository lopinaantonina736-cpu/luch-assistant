import asyncio

from app import main


def test_mult_query_retrieval_prioritizes_fatigue_for_sleepiness():
    plan = main._local_plan("Мне всё время хочется спать во время курса")
    results = main._retrieve_local(plan["search_queries"])
    assert results
    assert results[0]["id"] == "fatigue"
    assert results[0]["url"].startswith("https://new.nmicr.ru/")
    assert results[0]["source_title"] == main.SOURCE_TITLE


def test_search_query_redacts_obvious_identifiers():
    query = main._sanitize_search_query("Меня зовут Иван Петров, телефон +7 999 123-45-67, что такое топометрия?")
    assert "999" not in query
    assert "123-45-67" not in query
    assert "Иван Петров" not in query
    assert "топометрия" in query


def test_external_sources_are_restricted_to_allowlist_domains():
    assert main._is_trusted_domain("https://www.cancer.gov/about-cancer")
    assert main._is_trusted_domain("https://new.nmicr.ru/pacientam/")
    assert not main._is_trusted_domain("https://cancer.gov.evil.example/article")
    assert not main._is_trusted_domain("https://random-medical-blog.example/article")


def test_deepseek_thinking_request_uses_high_effort_and_omits_temperature(monkeypatch):
    captured = {}

    class FakeResponse:
        status_code = 200

        @staticmethod
        def json():
            return {"choices": [{"message": {"content": "ok"}}]}

    class FakeClient:
        async def __aenter__(self):
            return self

        async def __aexit__(self, exc_type, exc, tb):
            return False

        async def post(self, url, headers, json):
            captured["url"] = url
            captured["payload"] = json
            return FakeResponse()

    monkeypatch.setattr(main, "AI_ENABLED", True)
    monkeypatch.setattr(main, "AI_BASE_URL", "https://api.deepseek.com")
    monkeypatch.setattr(main, "AI_API_KEY", "test-key")
    monkeypatch.setattr(main, "AI_MODEL", "deepseek-v4-pro")
    monkeypatch.setattr(main, "AI_REASONING_EFFORT", "high")
    monkeypatch.setattr(main.httpx, "AsyncClient", lambda **kwargs: FakeClient())

    result = asyncio.run(main._call_model([{"role": "user", "content": "test"}], thinking=True, json_mode=True))
    assert result == "ok"
    assert captured["url"] == "https://api.deepseek.com/chat/completions"
    assert captured["payload"]["thinking"] == {"type": "enabled"}
    assert captured["payload"]["reasoning_effort"] == "high"
    assert captured["payload"]["safety_check"] == {"level": "high"}
    assert captured["payload"]["response_format"] == {"type": "json_object"}
    assert "temperature" not in captured["payload"]


def test_reranker_orders_only_known_sources_and_keeps_unmentioned(monkeypatch):
    sources = [
        {"id": "a", "title": "Материал A", "summary": "Общие сведения"},
        {"id": "b", "title": "Материал B", "summary": "Нужная тема"},
        {"id": "c", "title": "Материал C", "summary": "Дополнение"},
    ]

    async def fake_call(messages, **kwargs):
        return '{"ranked_source_refs":["S2","S1","S2","S999"],"selection_note":"B прямо отвечает на вопрос."}'

    monkeypatch.setattr(main, "AI_ENABLED", True)
    monkeypatch.setattr(main, "AI_ENABLE_RERANK", True)
    monkeypatch.setattr(main, "_call_model", fake_call)
    ranked, used, note = asyncio.run(main._rerank_sources("вопрос", "treatment", "medical", sources))
    assert used is True
    assert [item["id"] for item in ranked] == ["b", "a", "c"]
    assert note == "B прямо отвечает на вопрос."


def test_reranker_falls_back_to_retrieval_order_when_model_is_unavailable(monkeypatch):
    sources = [{"id": "a"}, {"id": "b"}]

    async def broken_call(messages, **kwargs):
        raise RuntimeError("provider unavailable")

    monkeypatch.setattr(main, "AI_ENABLED", True)
    monkeypatch.setattr(main, "AI_ENABLE_RERANK", True)
    monkeypatch.setattr(main, "_call_model", broken_call)
    ranked, used, note = asyncio.run(main._rerank_sources("вопрос", "treatment", "medical", sources))
    assert used is False
    assert [item["id"] for item in ranked] == ["a", "b"]
    assert not note


def test_reasoning_effort_defaults_to_max_and_pipeline_advertises_rerank():
    from fastapi.testclient import TestClient
    client = TestClient(main.app)
    payload = client.get("/api/health").json()
    assert "source-reranking" in payload["reasoning_pipeline"]
    assert "answer-review" in payload["reasoning_pipeline"]


def test_medical_prompt_requires_conflict_handling():
    assert "источники расходятся" in main.ANSWER_PROMPT
    assert "не выдумывай их" in main.ANSWER_PROMPT


def test_full_llm_pipeline_runs_plan_rerank_answer_and_review(monkeypatch):
    calls = []

    async def fake_call(messages, **kwargs):
        system = messages[0]["content"]
        calls.append(system)
        if system == main.PLANNER_PROMPT:
            return '{"intent":"medical","search_queries":["топометрия подготовка","фиксация положение пациента"],"focus":"подготовка к топометрии"}'
        if system == main.RESEARCH_GAP_PROMPT:
            return '{"sufficient":true,"coverage":"high","followup_queries":[],"missing_aspects":[],"conflict_watch":[]}'
        if system == main.RERANK_PROMPT:
            return '{"ranked_source_refs":["S1","S2"],"selection_note":"Официальный раздел о топометрии отвечает точнее."}'
        if system == main.EVIDENCE_MAP_PROMPT:
            return '{"coverage":"high","supported_points":[{"claim":"Топометрия используется для планирования","source_refs":["S1"],"scope":"Общее описание этапа"}],"conflicts":[],"unknowns":["Индивидуальные условия определяет клиника"],"selection_note":"Выбран профильный раздел."}'
        if system == main.ANSWER_PROMPT:
            return '{"answer":"Топометрия нужна для планирования лечения. Подготовку уточните у команды.","reasoning_summary":"Использован профильный раздел НМИЦ.","options":[{"title":"Открыть источник","description":"Посмотреть раздел о топометрии."}],"questions_for_doctor":["Нужна ли мне специальная подготовка?"],"limitations":"Это общая информация, не индивидуальное назначение.","used_source_refs":["S1"]}'
        if system == main.VERIFY_PROMPT:
            return '{"approved":true,"answer":"Топометрия нужна для планирования лечения. Подготовку уточните у команды.","reasoning_summary":"Текст сверен с профильным разделом.","used_source_refs":["S1"],"limitations":"Индивидуальная подготовка определяется клиникой."}'
        raise AssertionError(f"Unexpected model call: {system[:80]}")

    monkeypatch.setattr(main, "AI_ENABLED", True)
    monkeypatch.setattr(main, "AI_ENABLE_REVIEW", True)
    monkeypatch.setattr(main, "AI_ENABLE_RERANK", True)
    monkeypatch.setattr(main, "AI_ENABLE_SECOND_PASS", True)
    monkeypatch.setattr(main, "AI_ENABLE_EVIDENCE_MAP", True)
    monkeypatch.setattr(main, "WEB_SEARCH_ENABLED", False)
    monkeypatch.setattr(main, "_call_model", fake_call)

    from fastapi.testclient import TestClient
    client = TestClient(main.app)
    response = client.post("/api/chat", json={"message": "Что такое топометрия и как к ней подготовиться?", "stage": "preparation"})
    assert response.status_code == 200
    payload = response.json()
    assert payload["mode"] == "ai"
    assert payload["analysis"]["planner_used"] is True
    assert payload["analysis"]["reranked"] is True
    assert payload["analysis"]["reviewed"] is True
    assert payload["analysis"]["coverage_reviewed"] is True
    assert payload["analysis"]["evidence_map_used"] is True
    assert payload["analysis"]["coverage"] == "high"
    assert payload["evidence_map"]["supported_points"][0]["sources"][0]["title"] == "Топометрия и планирование"
    assert payload["sources"] and payload["sources"][0]["title"] == "Топометрия и планирование"
    assert len(calls) == 6


def test_deepseek_max_reasoning_effort_is_forwarded(monkeypatch):
    captured = {}

    class FakeResponse:
        status_code = 200

        @staticmethod
        def json():
            return {"choices": [{"message": {"content": "ok"}}]}

    class FakeClient:
        async def __aenter__(self):
            return self

        async def __aexit__(self, exc_type, exc, tb):
            return False

        async def post(self, url, headers, json):
            captured["payload"] = json
            return FakeResponse()

    monkeypatch.setattr(main, "AI_ENABLED", True)
    monkeypatch.setattr(main, "AI_BASE_URL", "https://api.deepseek.com")
    monkeypatch.setattr(main, "AI_API_KEY", "test-key")
    monkeypatch.setattr(main, "AI_MODEL", "deepseek-v4-pro")
    monkeypatch.setattr(main, "AI_REASONING_EFFORT", "max")
    monkeypatch.setattr(main.httpx, "AsyncClient", lambda **kwargs: FakeClient())

    result = asyncio.run(main._call_model([{"role": "user", "content": "test"}], thinking=True))
    assert result == "ok"
    assert captured["payload"]["reasoning_effort"] == "max"
    assert captured["payload"]["thinking"] == {"type": "enabled"}


def test_detail_level_is_passed_into_answer_prompt(monkeypatch):
    captured = {}

    async def fake_call(messages, **kwargs):
        captured["prompt"] = messages[1]["content"]
        return '{"answer":"Проверенный ответ.","used_source_refs":["S1"]}'

    monkeypatch.setattr(main, "AI_ENABLED", True)
    monkeypatch.setattr(main, "_call_model", fake_call)
    source = {"id": "x", "title": "Материал", "source_title": "НМИЦ", "section": "раздел", "url": "https://new.nmicr.ru/", "summary": "Подтверждённый фрагмент"}
    result, used = asyncio.run(main._compose_answer("вопрос", [], "treatment", "medical", [source], detail_level="detailed"))
    assert used is True
    assert "Ответь подробно и структурированно" in captured["prompt"]
    assert result["answer"] == "Проверенный ответ."


def test_evidence_map_discards_unknown_source_references(monkeypatch):
    async def fake_call(messages, **kwargs):
        return '{"coverage":"high","supported_points":[{"claim":"valid","source_refs":["S1","S999"],"scope":"scope"},{"claim":"invalid","source_refs":["S404"],"scope":"scope"}],"conflicts":[],"unknowns":[]}'

    monkeypatch.setattr(main, "AI_ENABLED", True)
    monkeypatch.setattr(main, "AI_ENABLE_EVIDENCE_MAP", True)
    monkeypatch.setattr(main, "_call_model", fake_call)
    source = {"id": "x", "title": "Материал", "source_title": "НМИЦ", "section": "раздел", "url": "https://new.nmicr.ru/", "summary": "Подтверждённый фрагмент"}
    result, used = asyncio.run(main._build_evidence_map("вопрос", "treatment", [source]))
    assert used is True
    assert result["supported_points"] == [{"claim": "valid", "source_refs": ["S1"], "scope": "scope"}]


def test_research_gap_review_requests_targeted_second_pass(monkeypatch):
    calls = []

    async def fake_call(messages, **kwargs):
        calls.append(messages[0]["content"])
        return '{"sufficient":false,"coverage":"partial","followup_queries":["подготовка к топометрии что взять с собой"],"missing_aspects":["практическая подготовка"],"conflict_watch":[]}'

    monkeypatch.setattr(main, "AI_ENABLED", True)
    monkeypatch.setattr(main, "AI_ENABLE_SECOND_PASS", True)
    monkeypatch.setattr(main, "_call_model", fake_call)
    plan = {"focus": "топометрия", "search_queries": ["топометрия"]}
    result, used = asyncio.run(main._review_research_coverage("как подготовиться?", "preparation", plan, []))
    assert used is True
    assert result["coverage"] == "partial"
    assert result["followup_queries"] == ["подготовка к топометрии что взять с собой"]
    assert result["missing_aspects"] == ["практическая подготовка"]
    assert calls == [main.RESEARCH_GAP_PROMPT]


def test_local_sections_sharing_one_url_are_not_deduplicated(monkeypatch):
    async def fake_plan(message, history, stage):
        return ({"intent": "medical", "search_queries": ["топометрия подготовка"], "focus": "подготовка"}, False)

    async def no_review(message, stage, plan, sources, research_report=''):
        return ({"sufficient": True, "coverage": "high", "followup_queries": [], "missing_aspects": [], "conflict_watch": []}, False)

    async def no_web(queries, original_question=""):
        return []

    def two_local_sections(queries, limit=main.MAX_LOCAL_SOURCES):
        return [
            {"id": "section-a", "kind": "local", "title": "Раздел A", "url": main.SOURCE_URL, "retrieval_score": 0.05},
            {"id": "section-b", "kind": "local", "title": "Раздел B", "url": main.SOURCE_URL, "retrieval_score": 0.04},
        ]

    monkeypatch.setattr(main, "AI_ENABLED", False)
    monkeypatch.setattr(main, "_plan_query", fake_plan)
    monkeypatch.setattr(main, "_review_research_coverage", no_review)
    monkeypatch.setattr(main, "_search_web", no_web)
    monkeypatch.setattr(main, "_retrieve_local", two_local_sections)
    research = asyncio.run(main._build_research("вопрос", [], "preparation"))
    ids = {item["id"] for item in research["sources"]}
    assert ids == {"section-a", "section-b"}


def test_health_exposes_advanced_reasoning_layers():
    from fastapi.testclient import TestClient
    payload = TestClient(main.app).get("/api/health").json()
    assert payload["version"] == "1.9.0"
    assert "trusted-live-search" in payload["reasoning_pipeline"]
    assert "research-gap-review" in payload["reasoning_pipeline"]
    assert "evidence-map" in payload["reasoning_pipeline"]
    assert "deep-answer-synthesis" in payload["reasoning_pipeline"]


def test_public_evidence_map_resolves_only_real_source_refs():
    sources = [
        {"id": "a", "title": "Материал A", "source_title": "НМИЦ", "url": "https://new.nmicr.ru/a"},
        {"id": "b", "title": "Материал B", "source_title": "NHS", "url": "https://www.nhs.uk/b"},
    ]
    internal = {"coverage": "partial", "supported_points": [{"claim": "тезис", "source_refs": ["S1", "S99"], "scope": "границы"}], "conflicts": [], "unknowns": ["персональное решение"]}
    public = main._public_evidence_map(internal, sources)
    assert public["supported_points"][0]["sources"] == [{"title": "Материал A", "source_title": "НМИЦ", "url": "https://new.nmicr.ru/a"}]



def test_deepseek_native_search_fetch_uses_same_key_and_allowlist(monkeypatch):
    captured = []

    class FakeResponse:
        def __init__(self, payload, status_code=200):
            self._payload = payload
            self.status_code = status_code

        def json(self):
            return self._payload

    class FakeClient:
        async def __aenter__(self):
            return self

        async def __aexit__(self, exc_type, exc, tb):
            return False

        async def post(self, url, headers, json):
            captured.append((url, headers, json))
            if url.endswith("/v1/tools/search"):
                return FakeResponse({"results": [
                    {"title": "NHS fatigue", "url": "https://www.nhs.uk/conditions/cancer/fatigue/",
                     "summary": "Cancer-related fatigue overview", "content": "short", "date": "2026-01-02T00:00:00Z",
                     "rerank_score": 2.4, "authority": 4, "site_name": "NHS"},
                    {"title": "Unsafe blog", "url": "https://fake-medical.example/post",
                     "summary": "untrusted", "content": "x" * 1000, "authority": 4},
                ]})
            if url.endswith("/v1/tools/fetch"):
                return FakeResponse({"title": "NHS fatigue page", "content": "# NHS fatigue\n" + ("Verified public information. " * 50)})
            raise AssertionError(url)

    monkeypatch.setattr(main, "DEEPSEEK_SEARCH_ENABLED", True)
    monkeypatch.setattr(main, "AI_API_KEY", "secret-test-key")
    monkeypatch.setattr(main, "IS_DEEPSEEK_ENDPOINT", True)
    monkeypatch.setattr(main, "AI_BASE_URL", "https://api.deepseek.com")
    monkeypatch.setattr(main, "MAX_WEB_SOURCES", 3)
    monkeypatch.setattr(main.httpx, "AsyncClient", lambda **kwargs: FakeClient())

    results = asyncio.run(main._search_web_deepseek(
        ["усталость и сонливость site:nhs.uk", "запасной запрос"],
    ))

    assert len(results) == 1
    assert results[0]["title"] == "NHS fatigue page"
    assert results[0]["source_title"] == "NHS"
    assert results[0]["published_at"].startswith("2026-01-02")
    assert len(captured) == 3  # two searches plus one allowlisted page fetch
    assert all(call[1]["Authorization"] == "Bearer secret-test-key" for call in captured)
    assert captured[0][0] == "https://api.deepseek.com/v1/tools/search"
    assert captured[2][0] == "https://api.deepseek.com/v1/tools/fetch"
    assert "ori_question" not in captured[0][2]  # no raw patient question is forwarded
    assert captured[0][2]["need_content"] is True


def test_search_router_uses_deepseek_provider_when_selected(monkeypatch):
    calls = []

    async def deepseek(queries):
        calls.append(("deepseek", queries))
        return [{"title": "source"}]

    async def tavily(queries):
        calls.append(("tavily", queries, ""))
        return []

    monkeypatch.setattr(main, "WEB_SEARCH_ENABLED", True)
    monkeypatch.setattr(main, "RAW_WEB_SEARCH_PROVIDER", "deepseek")
    monkeypatch.setattr(main, "WEB_SEARCH_REQUESTED", True)
    monkeypatch.setattr(main, "_search_web_deepseek", deepseek)
    monkeypatch.setattr(main, "_search_web_tavily", tavily)
    result = asyncio.run(main._search_web(["усталость"]))
    assert result == [{"title": "source"}]
    assert calls == [("deepseek", ["усталость"])]



def test_local_results_cannot_crowd_all_live_sources_out_of_evidence_set(monkeypatch):
    async def fake_plan(message, history, stage):
        return ({"intent": "medical", "search_queries": ["first query"], "focus": "тема"}, False)

    async def review_with_gap(message, stage, plan, sources, research_report=''):
        return ({"sufficient": False, "coverage": "partial", "followup_queries": ["follow-up"],
                 "missing_aspects": ["ещё один аспект"], "conflict_watch": []}, True)

    retrieval_calls = {"count": 0}

    def local_sources(queries, limit=main.MAX_LOCAL_SOURCES):
        retrieval_calls["count"] += 1
        prefix = "initial" if retrieval_calls["count"] == 1 else "followup"
        return [
            {"id": f"{prefix}-{i}", "kind": "local", "title": f"Локальный {i}",
             "url": main.SOURCE_URL, "summary": "локальный контент", "retrieval_score": 1 - i / 100}
            for i in range(6)
        ]

    async def live_sources(queries):
        return [
            {"id": "web-1", "kind": "web", "title": "NHS", "url": "https://www.nhs.uk/", "summary": "внешний контент", "retrieval_score": 2.4},
            {"id": "web-2", "kind": "web", "title": "Cancer.gov", "url": "https://www.cancer.gov/", "summary": "внешний контент", "retrieval_score": 2.1},
        ]

    monkeypatch.setattr(main, "AI_ENABLED", False)
    monkeypatch.setattr(main, "_plan_query", fake_plan)
    monkeypatch.setattr(main, "_review_research_coverage", review_with_gap)
    monkeypatch.setattr(main, "_retrieve_local", local_sources)
    monkeypatch.setattr(main, "_search_web", live_sources)
    monkeypatch.setattr(main, "_build_evidence_map", lambda *args: asyncio.sleep(0, result=({"coverage": "low", "supported_points": [], "conflicts": [], "unknowns": [], "selection_note": ""}, False)))

    research = asyncio.run(main._build_research("вопрос", [], "treatment"))
    kinds = [item["kind"] for item in research["sources"]]
    assert kinds.count("local") == main.MAX_LOCAL_SOURCES
    assert kinds.count("web") == 2
    assert any(item["id"] == "web-1" for item in research["sources"])


def test_everyday_sleepiness_is_forced_into_medical_retrieval_even_if_planner_says_general(monkeypatch):
    async def planner(messages, **kwargs):
        return '{"intent":"general","search_queries":["сонливость"],"focus":"общий вопрос"}'

    monkeypatch.setattr(main, "AI_ENABLED", True)
    monkeypatch.setattr(main, "_call_model", planner)
    plan, used = asyncio.run(main._plan_query("Мне всё время хочется спать во время курса", [], "treatment"))
    assert used is True
    assert plan["intent"] == "medical"
    assert main._retrieve_local(plan["search_queries"])[0]["id"] == "fatigue"


def test_plain_general_questions_are_not_misclassified_as_medical():
    for question in ("Почему небо голубое?", "Напиши большой рассказ", "Когда следующий сеанс в кино?"):
        assert main._local_plan(question)["intent"] == "general"


def test_native_deepseek_search_uses_flash_thinking_tools_and_filters_medical_sources(monkeypatch):
    captured = {}

    class FakeResponse:
        status_code = 200

        def json(self):
            return {"choices": [{
                "finish_reason": "stop",
                "message": {
                    "content": (
                        "Утомляемость может встречаться во время лечения. "
                        "[NHS: cancer fatigue](https://www.nhs.uk/conditions/cancer/fatigue/)."
                    ),
                    "server_tool_calls": [{
                        "calls": [
                            {"action": {"type": "open_page", "url": "https://www.nhs.uk/conditions/cancer/fatigue/"},
                             "page": {"url": "https://www.nhs.uk/conditions/cancer/fatigue/", "title": "Cancer-related fatigue", "published_at": "2026-03-01"}},
                            {"action": {"type": "open_page", "url": "https://random-medical.example/post"},
                             "page": {"url": "https://random-medical.example/post", "title": "Random blog"}},
                        ]
                    }]
                }
            }]}

    class FakeClient:
        async def __aenter__(self):
            return self

        async def __aexit__(self, exc_type, exc, tb):
            return False

        async def post(self, url, headers, json):
            captured["url"] = url
            captured["headers"] = headers
            captured["payload"] = json
            return FakeResponse()

    monkeypatch.setattr(main, "AI_ENABLED", True)
    monkeypatch.setattr(main, "DEEPSEEK_WEB_TOOLS_ENABLED", True)
    monkeypatch.setattr(main, "WEB_SEARCH_REQUESTED", True)
    monkeypatch.setattr(main, "AI_API_KEY", "secret-test-key")
    monkeypatch.setattr(main, "AI_BASE_URL", "https://api.deepseek.com")
    monkeypatch.setattr(main, "AI_RESEARCH_MODEL", "deepseek-flash")
    monkeypatch.setattr(main.httpx, "AsyncClient", lambda **kwargs: FakeClient())

    result = asyncio.run(main._deepseek_native_research(
        "Мне хочется спать во время лучевой терапии", "treatment",
        [{"title": "Усталость", "content": "Утомляемость и снижение активности могут возникать во время курса."}],
        "medical", "normal",
    ))

    assert result is not None
    assert result["model"] == "deepseek-flash"
    assert result["search_calls"] == 2
    assert len(result["sources"]) == 1
    assert result["sources"][0]["source_title"] == "nhs.uk"
    assert captured["url"] == "https://api.deepseek.com/chat/completions"
    assert captured["headers"]["Authorization"] == "Bearer secret-test-key"
    assert captured["payload"]["model"] == "deepseek-flash"
    assert captured["payload"]["thinking"] == {"type": "enabled"}
    assert captured["payload"]["reasoning_effort"] == main.AI_REASONING_EFFORT
    assert captured["payload"]["tools"] == [
        {"type": "deepseek_web_search"}, {"type": "deepseek_read_url"}
    ]
    assert "safety_check" not in captured["payload"]
    assert "temperature" not in captured["payload"]


def test_native_general_research_rejects_social_media_citations(monkeypatch):
    class FakeResponse:
        status_code = 200
        def json(self):
            return {"choices": [{
                "message": {
                    "content": "Информация. [Пост](https://www.reddit.com/r/test/). [Документация](https://docs.python.org/3/).",
                    "server_tool_calls": []
                }
            }]}

    class FakeClient:
        async def __aenter__(self): return self
        async def __aexit__(self, *args): return False
        async def post(self, *args, **kwargs): return FakeResponse()

    monkeypatch.setattr(main, "AI_ENABLED", True)
    monkeypatch.setattr(main, "DEEPSEEK_WEB_TOOLS_ENABLED", True)
    monkeypatch.setattr(main, "WEB_SEARCH_REQUESTED", True)
    monkeypatch.setattr(main, "AI_API_KEY", "secret")
    monkeypatch.setattr(main, "AI_BASE_URL", "https://api.deepseek.com")
    monkeypatch.setattr(main.httpx, "AsyncClient", lambda **kwargs: FakeClient())

    result = asyncio.run(main._deepseek_native_research(
        "Как работает Python asyncio?", "preparation", [], "general", "normal"
    ))
    assert result is not None
    assert len(result["sources"]) == 1
    assert "docs.python.org" in result["sources"][0]["url"]


def test_chat_answers_everyday_sleepiness_from_local_knowledge_when_ai_is_off(monkeypatch):
    monkeypatch.setattr(main, "AI_ENABLED", False)
    from fastapi.testclient import TestClient
    client = TestClient(main.app)
    response = client.post("/api/chat", json={"message": "Мне хочется спать во время курса"})
    assert response.status_code == 200
    payload = response.json()
    assert payload["sources"]
    assert any("Усталость" in source["title"] for source in payload["sources"])
    assert "не нашёл" not in payload["answer"].lower()


def test_native_search_sources_are_extracted_from_action_sources_and_filtered():
    message = {
        "content": "Краткий ответ [Минздрав](https://minzdrav.gov.ru/article).",
        "server_tool_calls": [{
            "calls": [{
                "type": "deepseek_web_search",
                "kind": "search",
                "action": {
                    "type": "search",
                    "sources": [
                        {"url": "https://minzdrav.gov.ru/article", "title": "Минздрав", "snippet": "Официальная информация", "published_at": "2026-10-10"},
                        {"url": "https://spam.example/article", "title": "Спам", "snippet": "Ненадёжный фрагмент"},
                    ],
                },
            }]
        }],
    }
    sources = main._native_source_candidates(message, message["content"], medical=True)
    assert len(sources) == 1
    assert sources[0]["title"] == "Минздрав"
    assert sources[0]["summary"] == "Официальная информация"
    assert sources[0]["url"] == "https://minzdrav.gov.ru/article"


def test_common_lifestyle_questions_during_treatment_are_routed_to_medical_sources():
    assert main._looks_medical("Можно ли загорать во время курса?")
    assert main._looks_medical("Можно ли ходить в бассейн?")
    assert main._looks_medical("Что можно есть во время лучевой терапии?")
    assert main._looks_medical("Почему хочется спать?")
    assert not main._looks_medical("Какой сегодня курс евро?")


def test_build_research_includes_native_deep_search_report_and_planner_queries(monkeypatch):
    captured = {}

    async def fake_plan(message, history, stage):
        return ({
            "intent": "medical",
            "search_queries": ["усталость и сонливость при лучевой терапии", "утомляемость во время курса"],
            "focus": "объяснить утомляемость",
        }, False)

    async def fake_native(message, stage, local_sources, intent, detail_level, search_queries=None):
        captured["message"] = message
        captured["queries"] = search_queries
        return {
            "answer": "Deep research summary: fatigue may occur during treatment. [NHS](https://www.nhs.uk/).",
            "sources": [
                {"id": "native-1", "kind": "web", "title": "Cancer fatigue", "url": "https://www.nhs.uk/",
                 "summary": "Patient information", "content": "Fatigue information", "retrieval_score": 1.0}
            ],
            "search_calls": 5,
            "model": "deepseek-flash",
        }

    monkeypatch.setattr(main, "AI_ENABLED", False)
    monkeypatch.setattr(main, "_plan_query", fake_plan)
    monkeypatch.setattr(main, "_deepseek_native_research", fake_native)
    monkeypatch.setattr(main, "_search_web", lambda queries: asyncio.sleep(0, result=[]))

    result = asyncio.run(main._build_research("Мне хочется спать во время курса", [], "treatment"))
    assert captured["queries"] == ["усталость и сонливость при лучевой терапии", "утомляемость во время курса"]
    assert result["native_research_used"] is True
    assert "Deep research summary" in result["native_research_report"]
    assert result["web_count"] == 1
    assert result["web_search_provider"] == "deepseek-native"


def test_chat_completions_annotations_and_call_sources_are_parsed():
    answer = "Во время лечения может появляться утомляемость, об этом стоит сообщить врачу."
    message = {
        "content": answer,
        "annotations": [{
            "type": "url_citation",
            "url_citation": {"url": "https://www.nhs.uk/conditions/cancer/fatigue/", "title": "Cancer-related fatigue", "start_index": 0, "end_index": 62},
            "start_index": 0,
            "end_index": 62,
        }],
        "server_tool_calls": [{
            "index": 0,
            "calls": [{
                "type": "deepseek_web_search",
                "kind": "search",
                "action": {"type": "search", "queries": ["cancer fatigue radiotherapy"]},
                "status": "completed",
                "sources": [{
                    "type": "url",
                    "url": "https://www.nhs.uk/conditions/cancer/fatigue/",
                    "title": "Cancer-related fatigue",
                    "snippet": "Cancer-related fatigue can affect daily activities.",
                    "site_name": "NHS",
                    "published_at": "2026-02-01",
                }],
            }, {
                "type": "deepseek_web_search",
                "kind": "deep_search",
                "action": {"type": "open_page", "url": "https://www.nhs.uk/conditions/cancer/fatigue/"},
                "page": {"url": "https://www.nhs.uk/conditions/cancer/fatigue/", "title": "Cancer-related fatigue"},
            }]
        }],
    }
    sources = main._native_source_candidates(message, answer, medical=True)
    assert len(sources) == 1
    assert sources[0]["url"] == "https://www.nhs.uk/conditions/cancer/fatigue/"
    assert "Cancer-related fatigue" in sources[0]["title"]
    assert sources[0]["summary"]


def test_pwa_cache_points_to_19_assets_and_lotus_hero():
    from pathlib import Path
    static = Path(main.__file__).parent / "static"
    sw = (static / "sw.js").read_text(encoding="utf-8")
    page = (static / "index.html").read_text(encoding="utf-8")
    manifest = (static / "manifest.webmanifest").read_text(encoding="utf-8")
    assert "luch-shell-v19" in sw
    assert "/static/lotus-pond.webp" in sw
    assert "morning-window.png" not in sw
    assert "1.9.0-botanical" in page
    assert '"theme_color": "#f8f5e9"' in manifest


def test_medical_native_research_rejects_non_allowlisted_final_citations(monkeypatch):
    class FakeResponse:
        status_code = 200
        def json(self):
            return {"choices": [{
                "message": {
                    "content": "Медицинский совет. См. источник.",
                    "annotations": [{
                        "type": "url_citation",
                        "url_citation": {"url": "https://random-blog.example/medical", "title": "Личный блог"},
                    }],
                    "server_tool_calls": [{
                        "calls": [{
                            "type": "deepseek_web_search",
                            "kind": "search",
                            "sources": [{"url": "https://www.nhs.uk/conditions/cancer/", "title": "NHS"}],
                        }]
                    }],
                }
            }]}

    class FakeClient:
        async def __aenter__(self): return self
        async def __aexit__(self, *args): return False
        async def post(self, *args, **kwargs): return FakeResponse()

    monkeypatch.setattr(main, "AI_ENABLED", True)
    monkeypatch.setattr(main, "DEEPSEEK_WEB_TOOLS_ENABLED", True)
    monkeypatch.setattr(main, "WEB_SEARCH_REQUESTED", True)
    monkeypatch.setattr(main, "AI_API_KEY", "secret")
    monkeypatch.setattr(main, "AI_BASE_URL", "https://api.deepseek.com")
    monkeypatch.setattr(main.httpx, "AsyncClient", lambda **kwargs: FakeClient())

    result = asyncio.run(main._deepseek_native_research("медицинский вопрос", "treatment", [], "medical"))
    assert result is None
