const { createApp, ref, onMounted } = Vue;

createApp({
  setup() {
    const recording = ref(false);
    const userText = ref("");
    const aiText = ref("");
    const audioUrl = ref(null);
    const status = ref("Idle");

    // Dynamic Ollama model selection
    const availableModels = ref([]);
    const selectedModel = ref("");

    let mediaRecorder;
    let chunks = [];

    // Fetch available Ollama models
    onMounted(async () => {
      try {
        const res = await axios.get("http://127.0.0.1:8000/models");
        availableModels.value = res.data.models;
        if (availableModels.value.length > 0) {
          selectedModel.value = availableModels.value[0]; // default first model
        }
      } catch (err) {
        console.error("Error fetching models:", err);
      }
    });

    const startRecording = async () => {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaRecorder = new MediaRecorder(stream);

      chunks = [];
      mediaRecorder.ondataavailable = e => chunks.push(e.data);

      mediaRecorder.onstop = async () => {
        status.value = "Transcribing...";
        const blob = new Blob(chunks, { type: "audio/wav" });
        const formData = new FormData();
        formData.append("file", blob, "voice.wav");

        try {
          // Transcribe
          const res = await axios.post("http://127.0.0.1:8000/transcribe", formData);
          userText.value = res.data.text;

          // Ask AI
          status.value = "Thinking...";
          const answer = await axios.post("http://127.0.0.1:8000/ask", {
            prompt: userText.value,
            model: selectedModel.value
          });
          aiText.value = answer.data.answer;

          // TTS
          status.value = "Generating voice...";
          const speech = await axios.post(
            "http://127.0.0.1:8000/speak",
            { text: aiText.value },
            { responseType: "blob" }
          );
          audioUrl.value = URL.createObjectURL(speech.data);

          // Play audio
          status.value = "Playing...";
          const audio = new Audio(audioUrl.value);
          audio.play();
          audio.onended = () => { status.value = "Idle"; }

        } catch (err) {
          console.error("Error during processing:", err);
          status.value = "Error";
        }
      };

      mediaRecorder.start();
      recording.value = true;
      status.value = "Listening...";
    };

    const stopRecording = () => {
      if(mediaRecorder && mediaRecorder.state === "recording") {
        mediaRecorder.stop();
        recording.value = false;
      }
    };

    return {
      recording, userText, aiText, audioUrl, status,
      availableModels, selectedModel,
      startRecording, stopRecording
    };
  },

  template: `
    <div class="container">
      <h2>🎙️ AI Voice Assistant</h2>
      <p>Status: {{ status }}</p>

      <!-- Model selector -->
      <label for="modelSelect">Select Model:</label>
      <select v-model="selectedModel" id="modelSelect">
        <option v-for="model in availableModels" :key="model" :value="model">{{ model }}</option>
      </select>

      <button v-if="!recording" @click="startRecording">🎤 Start Recording</button>
      <button v-if="recording" @click="stopRecording" class="red">⏹ Stop</button>

      <div class="user-text" v-if="userText">
        <strong>You:</strong><br>{{ userText }}
      </div>

      <div class="response-box" v-if="aiText">
        <strong>AI:</strong><br>{{ aiText }}
      </div>

      <audio v-if="audioUrl" :src="audioUrl" controls autoplay></audio>
    </div>
  `
}).mount("#app");
