const { createApp, ref } = Vue;

createApp({
  setup() {
    const recording = ref(false);
    const userText = ref("");
    const aiText = ref("");
    const audioUrl = ref(null);
    const status = ref("Idle");
    let mediaRecorder = null;
    let chunks = [];

    const startRecording = async () => {
      if (recording.value) return; // prevent multiple recordings
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaRecorder = new MediaRecorder(stream);

        chunks = [];
        mediaRecorder.ondataavailable = e => chunks.push(e.data);

        mediaRecorder.onstop = async () => {
          try {
            status.value = "Transcribing...";
            const blob = new Blob(chunks, { type: "audio/wav" });
            const formData = new FormData();
            formData.append("file", blob, "voice.wav");

            const res = await axios.post("http://127.0.0.1:8000/transcribe", formData);
            userText.value = res.data.text || "";
            if (!userText.value) {
              status.value = "Idle";
              return;
            }

            status.value = "Thinking...";
            const answer = await axios.post("http://127.0.0.1:8000/ask", {
              prompt: userText.value
            });
            aiText.value = answer.data.answer || "";

            if (!aiText.value) {
              status.value = "Idle";
              return;
            }

            status.value = "Generating voice...";
            const speech = await axios.post(
              "http://127.0.0.1:8000/speak",
              { text: aiText.value },
              { responseType: "blob" }
            );

            audioUrl.value = URL.createObjectURL(speech.data);
            status.value = "Playing...";

            const audio = new Audio(audioUrl.value);
            audio.play();
            audio.onended = () => { status.value = "Idle"; };

          } catch (err) {
            console.error("Error during processing:", err);
            status.value = "Idle";
          }
        };

        mediaRecorder.start();
        recording.value = true;
        status.value = "Listening...";
      } catch (err) {
        console.error("Error accessing microphone:", err);
        status.value = "Idle";
      }
    };

    const stopRecording = () => {
      if (mediaRecorder && mediaRecorder.state === "recording") {
        mediaRecorder.stop();
        recording.value = false;
        status.value = "Processing...";
      }
    };

    return {
      recording, userText, aiText, audioUrl, status,
      startRecording, stopRecording
    };
  },

  template: `
    <div class="container">
      <h2>🎙️ AI Voice Assistant</h2>
      <p>Status: {{ status }}</p>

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
