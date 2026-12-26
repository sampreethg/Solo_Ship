"""Minimal Sarvam AI chat completion test script."""

import os
from pathlib import Path
from dotenv import load_dotenv
from sarvamai import SarvamAI

load_dotenv(Path(__file__).resolve().parent / ".env")

api_key = os.getenv("SARVAM_API_KEY", "").strip()
if not api_key:
    raise SystemExit("SARVAM_API_KEY is missing. Paste your key into backend/.env and re-run.")

client = SarvamAI(api_subscription_key=api_key)

response = client.chat.completions(
    model="sarvam-105b",
    messages=[
        {"role": "user", "content": "Say hello in one sentence and mention reading books."}
    ],
)

print(response.choices[0].message.content)
