const { createApp, ref, onMounted } = Vue;

createApp({
  setup() {
    const recording = ref(false);
    const status = ref("Idle");
    const audioUrl = ref(null);
    const history = ref([]);
    const mediaRecorder = ref(null);
    let chunks = [];

    // REAL audio element reference (for <audio ...> in HTML)
    const audioElement = ref(null);

    // Separate Audio() player (for autoplay)
    const audioPlayer = ref(null);

    const availableModels = ref([]);
    const selectedModel = ref("llama3");

    const availableVoices = ref([
      "ar-SA-HamedNeural",
      "ar-SA-ZariyahNeural",
      "ar-SA-SaraNeural",
      "en-US-AriaNeural",
      "en-US-GuyNeural"
    ]);

    const selectedVoice = ref("en-US-AriaNeural");

    // Load installed models from backend
    const fetchModels = async () => {
      try {
        const res = await axios.get("http://127.0.0.1:8000/models");
        availableModels.value = res.data.models;
        if (availableModels.value.length) {
          selectedModel.value = availableModels.value[0];
        }
      } catch (err) {
        console.error("Error fetching models:", err);
      }
    };

    // Stop current audio playback (works for both Audio() and <audio>)
    const stopAudio = () => {
  if (audioPlayer.value) {
    audioPlayer.value.pause();
    audioPlayer.value.currentTime = 0;
    audioPlayer.value = null;
  }
  if (audioUrl.value) {
    URL.revokeObjectURL(audioUrl.value); // free memory
    audioUrl.value = null;               // remove audio from UI
  }
  status.value = "Idle";
};

    const startRecording = async () => {
      stopAudio(); // stop existing audio first

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaRecorder.value = new MediaRecorder(stream);
      chunks = [];

      mediaRecorder.value.ondataavailable = e => chunks.push(e.data);

      mediaRecorder.value.onstop = async () => {
        status.value = "Transcribing...";
        const blob = new Blob(chunks, { type: "audio/wav" });
        const formData = new FormData();
        formData.append("file", blob, "voice.wav");

        try {
          // Whisper transcription
          const res = await axios.post("http://127.0.0.1:8000/transcribe", formData);
          const userText = res.data.text;
          history.value.push({ type: "user", text: userText });

          status.value = "Thinking...";
          // LLM reply
          const answer = await axios.post("http://127.0.0.1:8000/ask", {
            prompt: userText,
            model: selectedModel.value
          });
          const aiText = answer.data.answer;
          history.value.push({ type: "ai", text: aiText });

          status.value = "Generating voice...";

          // TTS
          const speech = await axios.post(
            "http://127.0.0.1:8000/speak",
            { text: aiText, voice: selectedVoice.value },
            { responseType: "blob" }
          );

          stopAudio(); // stop previous audio

          // Create playable audio URL
          audioUrl.value = URL.createObjectURL(speech.data);

          // Auto-play using JS Audio()
          audioPlayer.value = new Audio(audioUrl.value);
          audioPlayer.value.play();

          audioPlayer.value.onended = () => {
            status.value = "Idle";
          };

        } catch (err) {
          console.error("Error during processing:", err);
          status.value = "Error";
        }
      };

      mediaRecorder.value.start();
      recording.value = true;
      status.value = "Listening...";
    };

    const stopRecording = () => {
      if (mediaRecorder.value && mediaRecorder.value.state === "recording") {
        mediaRecorder.value.stop();
        recording.value = false;
      }
    };

    onMounted(() => {
      fetchModels();

      // Link <audio> element once page loads
      audioElement.value = document.querySelector("audio");
    });

    return {
      recording, status, audioUrl, history,
      startRecording, stopRecording, stopAudio,
      availableModels, selectedModel,
      availableVoices, selectedVoice
    };
  }
}).mount("#app");
