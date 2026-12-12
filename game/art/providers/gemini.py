"""
gemini -- Gemini API image provider for ref2game gen.py (Willy's Defense Adventures).

Auth: the cloud session's network proxy injects the real `x-goog-api-key` header for
generativelanguage.googleapis.com, so no env var is needed here. Locally, set GEMINI_API_KEY.
Pattern A (sync JSON): POST {API_BASE}/models/<model>:generateContent
  contents[0].parts = [text, inline_data(ref 1), inline_data(ref 2), ...]
  generationConfig = {responseModalities: ["IMAGE"], imageConfig: {aspectRatio, imageSize}}
Output: candidates[0].content.parts[*].inlineData (base64, image/jpeg). No native alpha -> gen.py keys.
Verified 2026-12-12 by live calls (see study/GENERATOR.md).
"""
import math
import os

from gen import GenError, data_uri, dry_note, http_json, save_b64

API_BASE = "https://generativelanguage.googleapis.com/v1beta"
ASPECTS = ["1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9", "21:9"]

CAPS = {
    "native_alpha": False,
    "max_refs": 6,
    "sizes": ASPECTS,
    "edit": True,
    "env": [],                      # proxy-injected key; GEMINI_API_KEY used when present
    "default_model": "gemini-3.1-flash-image",
    "labels": True,
    "style_bible": True,
}


def _auth():
    return {"x-goog-api-key": os.environ.get("GEMINI_API_KEY") or "proxy-injected"}


def _aspect(size):
    w, h = size
    r = w / h
    return min(ASPECTS, key=lambda a: abs(math.log(r / (int(a.split(":")[0]) / int(a.split(":")[1])))))


def generate(prompt, refs, size, transparent, model, out_raw, opts, dry_run):
    model = model or CAPS["default_model"]
    parts = [{"text": prompt}]
    for r in refs:
        uri = data_uri(r, max_edge=int(opts.get("ref_edge", 1536)))
        mime, b64 = uri[5:].split(";base64,", 1)
        parts.append({"inline_data": {"mime_type": mime, "data": b64}})
    tier = opts.get("image_size") or ("2K" if size[0] * size[1] > 1300 * 1300 else "1K")
    body = {"contents": [{"parts": parts}],
            "generationConfig": {"responseModalities": ["IMAGE"],
                                 "imageConfig": {"aspectRatio": _aspect(size), "imageSize": tier}}}
    body["generationConfig"].update(opts.get("params") or {})
    if dry_run:
        dry_note(f"model={model} aspect={_aspect(size)} imageSize={tier} refs={len(refs)}")
    r = http_json("POST", f"{API_BASE}/models/{model}:generateContent", body, _auth(),
                  timeout=float(opts.get("timeout", 300)), dry_run=dry_run)
    if dry_run:
        return {"dry_run": True}
    data = r.json
    cands = data.get("candidates") or []
    if not cands:
        raise GenError(f"no candidates (blocked?): {str(data.get('promptFeedback') or data)[:400]}")
    for p in (cands[0].get("content") or {}).get("parts") or []:
        inl = p.get("inlineData") or p.get("inline_data")
        if inl and inl.get("data"):
            return {"path": save_b64(inl["data"], out_raw), "native_alpha": False,
                    "request_id": data.get("responseId"), "model": model}
    raise GenError(f"no image in response (finishReason={cands[0].get('finishReason')}): {str(cands[0])[:300]}")
