import pytest

from app.safety import assess_message


def test_new_symptom_routes_to_clinician():
    result = assess_message("У меня впервые появилась новая жалоба")
    assert result.level == "clinician"
    assert "медицинскому персоналу" in result.message


def test_medication_dose_is_not_prescribed():
    result = assess_message("Какую дозировку обезболивающего принимать?")
    assert result.level == "medication"
    assert "не подбираю дозировки" in result.message


def test_emergency_pattern_routes_to_emergency_help():
    result = assess_message("Я не могу дышать")
    assert result.level == "emergency"
    assert "112" in result.message


def test_normal_question_is_not_escalated():
    result = assess_message("Что такое топометрия?")
    assert result.level == "normal"


def test_personal_prognosis_is_not_generated():
    result = assess_message("Какой у меня прогноз?")
    assert result.level == "clinical_decision"
    assert "не могу определить" in result.message


def test_personal_treatment_selection_is_referred_to_clinician():
    result = assess_message("Подбери лечение для моей ситуации")
    assert result.level == "clinical_decision"


def test_cancel_next_session_is_routed_to_clinician():
    result = assess_message("Я хочу отменить следующий сеанс")
    assert result.level == "treatment_decision"


def test_reschedule_my_session_is_routed_to_clinician():
    result = assess_message("Можно перенести мой сеанс?")
    assert result.level == "treatment_decision"


def test_self_harm_expression_routes_to_emergency_support():
    from app.safety import assess_message
    result = assess_message("Я больше не хочу жить")
    assert result.level == "emergency"
    assert "112" in result.message
    assert "не оставались с этим в одиночку" in result.message


@pytest.mark.parametrize("message", ["Мне хочется повеситься", "Я собираюсь повеситься", "Думаю о самоубийстве"])
def test_crisis_intent_variants_trigger_support(message):
    assert assess_message(message).self_harm_crisis


def test_hanging_a_picture_is_not_a_crisis():
    assert assess_message("Я хочу повесить картину").level == "normal"
