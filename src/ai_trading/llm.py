"""Claude 호출을 한곳에 모은 파일. 팀들은 이 클래스를 통해서만 Claude 를 써요."""
from __future__ import annotations

import json
from typing import Any, Protocol

MODEL = "claude-opus-5-5"
FALLBACK_BETA = "server-side-fallback-2026-07-01"


class LLMError(RuntimeError):
    pass


class LLM(Protocol):
    def ask_json(self, system: str, prompt: str, schema: dict) -> dict: ...
    def research(self, system: str, prompt: str, allowed_domains: list[str]) -> str: ...


def _text_of(response: Any) -> str:
    if response.stop_reason == "refusal":
        raise LLMError("Claude 가 이 요청에 답하지 않았어요.")
    return "".join(b.text for b in response.content if b.type == "text")


class ClaudeLLM:
    def __init__(self, api_key: str | None = None, model: str = MODEL, effort: str = "medium"):
        import anthropic

        self.client = anthropic.Anthropic(api_key=api_key) if api_key else anthropic.Anthropic()
        self.model = model
        self.effort = effort

    def ask_json(self, system: str, prompt: str, schema: dict) -> dict:
        """정해진 JSON 모양으로만 답을 받아요."""
        response = self.client.beta.messages.create(
            model=self.model,
            max_tokens=16000,
            betas=[FALLBACK_BETA],
            fallbacks="default",
            system=system,
            output_config={"effort": self.effort, "format": {"type": "json_schema", "schema": schema}},
            messages=[{"role": "user", "content": prompt}],
        )
        return json.loads(_text_of(response))

    def research(self, system: str, prompt: str, allowed_domains: list[str]) -> str:
        """지정한 사이트(신뢰 언론사)에서만 웹 검색해서 정리한 글을 받아요."""
        messages = [{"role": "user", "content": prompt}]
        for _ in range(5):
            with self.client.beta.messages.stream(
                model=self.model,
                max_tokens=32000,
                betas=[FALLBACK_BETA],
                fallbacks="default",
                system=system,
                output_config={"effort": self.effort},
                tools=[{
                    "type": "web_search_20260318",
                    "name": "web_search",
                    "max_uses": 8,
                    "allowed_domains": allowed_domains,
                }],
                messages=messages,
            ) as stream:
                response = stream.get_final_message()
            if response.stop_reason != "pause_turn":
                return _text_of(response)
            messages = messages + [{"role": "assistant", "content": response.content}]
        raise LLMError("웹 검색이 너무 오래 걸려서 멈췄어요.")
