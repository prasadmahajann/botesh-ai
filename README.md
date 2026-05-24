# 🤖 Botesh - Advanced AI Assistant

**Botesh** is a premium, full-stack, ultra-responsive AI assistant built on top of the Google Gemini API. Combining Flask, vanilla frontend tech (HTML, CSS, JS), and an SQLite database, it serves as a highly capable personal assistant that can execute local operations, perform real-time web searches, handle multimodal inputs (vision and voice), and adapt dynamically to user inputs.

This project was built from scratch in **1 month**.

---

## 🚀 Capabilities

* **🤖 Master Persona & Dynamic Streaming:** Pre-configured with a warm, principal-engineer-like persona. Supports real-time text streaming for high-speed interactions.
* **🧠 Smart Auto-Tune Engine:** Automatically analyzes incoming user prompts in a first-pass check to determine the optimal Gemini model (`Flash` for simple tasks vs `Pro` for complex logic), temperature, and whether web search is required—updating UI settings on-the-fly.
* **🌐 Web Search Integration:** Natively invokes the Google Search tool for up-to-the-minute real-world facts, news, and external knowledge.
* **🛠️ Local Tool Calling (Agentic Workflows):** When local tools are active, Botesh can interact directly with your machine:
  * **File operations:** Read and write local text files.
  * **Python Execution:** Safely run Python scripts locally and return output.
  * **Time context:** Retrieve live date and time.
* **🎙️ Multimodal Inputs:** 
  * **Vision:** Support for image uploads (`png`, `jpeg`, `webp`) to process visual questions.
  * **Voice:** Microphone input using the browser's `MediaRecorder` API to capture and stream spoken queries.
* **🔊 Text-to-Speech (TTS):** Incremental voice read-outs of chatbot answers sentence-by-sentence.
* **💾 Persistent History:** Full SQLite database integration (`botesh.db`) to save, reload, and manage chat history and settings.
* **📄 Exportable Chats:** One-click exports of full chat logs directly to Markdown (`.md`) or PDF formats.

---

## 💡 How it Solves Real-World Problems

1. **Information Age Retrieval (Web Search):** General LLMs suffer from knowledge cut-offs. Botesh solves this by dynamically fetching search results for current events, ensuring answers are always accurate and timely.
2. **Reducing Latency & API Costs (Auto-Tune):** Developers and businesses struggle with choosing the right model size. The Auto-Tune classifier automatically routes simple queries to the cheaper, faster `Gemini 2.5 Flash` model, and only escalates to `Gemini 2.5 Pro` for heavy coding or mathematics.
3. **Accessibility & Hands-Free Use:** The combined Audio Recording + Text-to-Speech streaming allows users to interact with their system without needing to type or read long blocks of text.
4. **Local Automation (Tools):** Standard cloud chatbots are isolated sandbox environments. Botesh can read local scripts, write code outputs, run tests, and check status directly, acting as a real-time developer co-pilot.

---

## 🛠️ Tech Stack

* **Backend:** Python, Flask, Flask-CORS, SQLite3, Google GenAI SDK (`google-genai`)
* **Frontend:** Vanilla HTML5, CSS3 (Glassmorphism, Dark Mode, Custom animations), JavaScript (ES6)
* **Alternative UI:** Gradio (`chatbot.py`)

---

## 📦 Getting Started

### Prerequisites

Ensure you have Python installed and the required dependencies:

```bash
pip install flask flask-cors google-genai gradio
```

### Installation & Launching

1. Clone this repository:
   ```bash
   git clone https://github.com/<your-username>/botesh-chatbot.git
   cd botesh-chatbot
   ```
2. Set your Gemini API Key in your environment variables, or paste it directly in the web UI sidebar (retrieved from [Google AI Studio](https://aistudio.google.com/)).
3. Run the launcher:
   * **Windows:** Double-click the **`Run_Chatbot.bat`** file.
   * **Manual:** Run `python app.py` and navigate to `http://127.0.0.1:5000` in your web browser.
