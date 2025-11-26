import os
import json
import asyncio
from concurrent.futures import ThreadPoolExecutor
from fastapi import FastAPI, UploadFile, File, Body
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
import whisper
import requests
import edge_tts

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"]
)

OLLAMA_URL = "http://localhost:11434/api/generate"

# -----------------------------
# Whisper Model
# -----------------------------
print("🟢 Loading Whisper model...")
model_whisper = whisper.load_model("base")
print("✅ Whisper model loaded")

# -----------------------------
# Thread executor for async Whisper
# -----------------------------
executor = ThreadPoolExecutor()

# -----------------------------
# Transcribe Audio
# -----------------------------
@app.post("/transcribe")
async def transcribe(file: UploadFile = File(...)):
    print("🟢 /transcribe called")
    audio_path = f"temp_{file.filename}"
    with open(audio_path, "wb") as f:
        f.write(await file.read())
    print(f"📁 Saved audio file: {audio_path}")

    loop = asyncio.get_event_loop()
    try:
        print("⏳ Running whisper.transcribe...")
        result = await loop.run_in_executor(executor, model_whisper.transcribe, audio_path)
        print(f"✅ Transcription done: {result['text']}")
    except Exception as e:
        print(f"❌ Error in transcription: {e}")
        return {"text": ""}

    os.remove(audio_path)
    print(f"🗑️ Removed audio file: {audio_path}")
    return {"text": result["text"]}

# -----------------------------
# Ask AI
# -----------------------------
@app.post("/ask")
async def ask_ai(payload: dict = Body(...)):
    prompt = payload.get("prompt", "")
    model = payload.get("model", "llama3")  # fallback
    print(f"🟢 /ask called with prompt: {prompt} and model: {model}")

    try:
        response = requests.post(OLLAMA_URL, json={"model": model, "prompt": prompt}, stream=True)
        full_answer = ""
        for line in response.iter_lines():
            if line:
                chunk = json.loads(line.decode())
                full_answer += chunk.get("response", "")
        print(f"✅ AI full_answer: {full_answer}")
    except Exception as e:
        print(f"❌ Error in /ask: {e}")
        full_answer = ""

    return {"answer": full_answer}

# -----------------------------
# TTS
# -----------------------------
@app.post("/speak")
async def speak_text(payload: dict = Body(...)):
    text = payload.get("text", "")
    voice = payload.get("voice", "en-US-AriaNeural")
    print(f"🟢 /speak called with voice: {voice}")

    try:
        tts = edge_tts.Communicate(text, voice)
        await tts.save("reply.mp3")
        print("✅ TTS saved as reply.mp3")
        return FileResponse("reply.mp3", media_type="audio/mpeg")
    except Exception as e:
        print(f"❌ Error in /speak: {e}")
        return {"error": str(e)}

# -----------------------------
# Get Installed Ollama Models
# -----------------------------
@app.get("/models")
async def list_models():
    try:
        # Use `ollama list` CLI instead of HTTP
        stream = os.popen("ollama list")
        output = stream.read()
        model_names = [line.split()[0] for line in output.splitlines() if line.strip()]
        print(f"🟢 Available models: {model_names}")
        return {"models": model_names}
    except Exception as e:
        print(f"❌ Error fetching models: {e}")
        return {"models": []}
