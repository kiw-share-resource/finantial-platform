import pytest

from strategy_api.domain.strategies.base import Strategy


class TestStrategyABC:
    def test_cannot_instantiate(self) -> None:
        with pytest.raises(TypeError):
            Strategy()  # type: ignore[abstract]

    def test_subclass_must_implement_on_depth(self) -> None:
        class Incomplete(Strategy):
            def name(self) -> str:
                return "x"

        with pytest.raises(TypeError):
            Incomplete()  # type: ignore[abstract]
