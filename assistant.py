import os
import sounddevice as sd
import soundfile as sf
import whisper
import requests
import json
import asyncio
import edge_tts

# -----------------------------
# SETTINGS
# -----------------------------
OLLAMA_URL = "http://localhost:11434/api/generate"
MODEL = "llama3"
VOICE = "en-US-AriaNeural"
RECORD_SECONDS = 5
SAMPLE_RATE = 44100


# -----------------------------
# RECORD AUDIO
# -----------------------------
def record_audio(filename="input.wav"):
    print("🎤 Recording... Speak now!")
    audio = sd.rec(int(RECORD_SECONDS * SAMPLE_RATE), samplerate=SAMPLE_RATE, channels=1)
    sd.wait()
    sf.write(filename, audio, SAMPLE_RATE)
    print("✔ Recorded.")
    return filename


# -----------------------------
# SPEECH → TEXT (Whisper)
# -----------------------------
def speech_to_text(audio_file):
    print("🔍 Transcribing...")
    model = whisper.load_model("base")
    result = model.transcribe(audio_file)
    print("📝 You said:", result["text"])
    return result["text"]


# -----------------------------
# ASK OLLAMA
# -----------------------------
def ask_ollama(prompt):
    print("🤖 Thinking...")
    data = {"model": MODEL, "prompt": prompt}
    response = requests.post(OLLAMA_URL, json=data, stream=True)
    full_answer = ""
    for line in response.iter_lines():
        if line:
            chunk = json.loads(line.decode())
            full_answer += chunk.get("response", "")
    print("💬 AI:", full_answer)
    return full_answer


# -----------------------------
# TEXT → SPEECH (Edge TTS)
# -----------------------------
async def speak_text(text):
    print("🔊 Speaking...")
    tts = edge_tts.Communicate(text, VOICE)
    await tts.save("reply.mp3")
    os.system("reply.mp3")


# -----------------------------
# MAIN LOOP
# -----------------------------
async def main():
    while True:
        input("Press Enter to start recording...")
        audio_file = record_audio()

        input("Press Enter to stop recording and transcribe...")
        text = speech_to_text(audio_file)

        if text.strip().lower() in ["stop", "exit", "quit"]:
            print("👋 Goodbye!")
            break

        answer = ask_ollama(text)

        input("Press Enter to play AI answer...")
        await speak_text(answer)


if __name__ == "__main__":
    asyncio.run(main())
