"""Small smoke test for the local Ollama server.

No third-party packages are needed: it uses only the Python standard library.
Configure with OLLAMA_BASE_URL / OLLAMA_MODEL, or pass a message as argv[1].
"""

import json
import os
import sys
import urllib.error
import urllib.request

BASE_URL = os.getenv("OLLAMA_BASE_URL", "http://127.0.0.1:11434").rstrip("/")
MODEL = os.getenv("OLLAMA_MODEL", "hf.co/LiquidAI/LFM2.5-2.6B-GGUF:Q4_K_M")
MESSAGE = " ".join(sys.argv[1:]) or "Como você está?"


def main() -> None:
    payload = {
        "model": MODEL,
        "prompt": MESSAGE,
        "stream": False,
        "think": False,
        "keep_alive": -1,
        "options": {"num_ctx": 1024, "num_predict": 32, "temperature": 0.2},
    }
    request = urllib.request.Request(
        f"{BASE_URL}/api/generate",
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )

    try:
        # A cold start can take a couple of minutes while Ollama loads the model.
        with urllib.request.urlopen(request, timeout=300) as response:
            body = json.load(response)
    except urllib.error.HTTPError as error:
        detail = error.read().decode("utf-8", errors="replace")
        raise SystemExit(f"Ollama HTTP {error.code}: {detail}") from error
    except urllib.error.URLError as error:
        raise SystemExit(
            f"Não foi possível conectar em {BASE_URL}. O Ollama está rodando? {error}"
        ) from error

    content = str(body.get("response", "")).strip()
    if "</think>" in content:
        content = content.rsplit("</think>", 1)[-1].strip()
    if not content:
        raise SystemExit(f"Resposta inesperada do Ollama: {body}")
    print(content)


if __name__ == "__main__":
    main()
