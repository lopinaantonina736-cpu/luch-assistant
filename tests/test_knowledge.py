import pytest

from app.knowledge import KNOWLEDGE, list_knowledge, search_knowledge


def test_knowledge_has_core_treatment_topics():
    ids = {item["id"] for item in KNOWLEDGE}
    assert {"topometry", "sessions", "dermatitis", "mucositis", "fatigue", "aftercare", "emotions"} <= ids


def test_topometry_question_retrieves_topometry_first():
    results = search_knowledge("Что такое топометрия и как к ней подготовиться?", limit=3)
    assert results
    assert results[0]["id"] == "topometry"


def test_dermatitis_question_retrieves_dermatitis_first():
    results = search_knowledge("Что делать при лучевом дерматите и зуде кожи?", limit=3)
    assert results
    assert results[0]["id"] == "dermatitis"


@pytest.mark.parametrize(("question", "expected"), [
    ("Что такое топомтерия?", "topometry"),
    ("Как попросить близких помочь с покупками?", "asking-family-for-help"),
    ("Что входит в план наблюдения после курса?", "follow-up-plan"),
    ("Можно ли взять сопровождающего на приём?", "talk-with-care-team"),
    ("Как позвать персонал, если он в другой комнате?", "external-beam-procedure"),
])
def test_search_handles_topic_vocabulary_and_a_typo(question, expected):
    results = search_knowledge(question)
    assert results and results[0]["id"] == expected


def test_library_preserves_the_source_of_each_material():
    cards = {card["id"]: card for card in list_knowledge()}
    assert cards["follow-up-plan"]["source_url"].startswith("https://www.cancer.gov/")
    assert cards["topometry"]["source_url"].startswith("https://new.nmicr.ru/")
