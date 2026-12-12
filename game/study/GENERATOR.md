# Generator: Gemini API (2026-12-12)

- Auth: header `x-goog-api-key`; key issued in Google AI Studio, project `willys-defense`, billing Tier 1. In cloud
  sessions the network proxy injects it (no env var). Locally: `GEMINI_API_KEY`. — verified (live 200)
- Endpoint: `POST https://generativelanguage.googleapis.com/v1beta/models/<model>:generateContent`, sync. — verified
- Models with image output (models.list): gemini-3.1-flash-image (default), gemini-3.1-flash-lite-image (draft),
  gemini-3-pro-image (quality), gemini-2.5-flash-image. — verified
- Refs: `inline_data {mime_type, data(base64)}` parts after the text part. — used, verified by output
- Sizes: `generationConfig.imageConfig.aspectRatio` ("9:16" → 768×1376 at imageSize "1K"). — verified
- Native alpha: none; output is JPEG → magenta/green key, chosen per asset. — verified
- Seeds: not used.
- Pricing: ~1120 image output tokens per 1K image; ~$60 / 1M image tokens → ≈ $0.07 per image (flash). — unverified
  (official pricing page not fetched; third-party: $0.045–0.08). Budget: $8 / month (user), from the $10 Pro credits.
- Content: phrase zombies as goofy cartoon, no blood/gore.
