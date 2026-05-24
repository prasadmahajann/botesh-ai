import os
import sys

try:
    import gradio as gr
    from google import genai
    from google.genai import types
except ImportError:
    print("Dependencies missing! Please ensure you ran:")
    print("pip install gradio google-genai")
    sys.exit(1)

# Global variables to store the client and chat session
client = None
chat_session = None

def get_api_key():
    return os.environ.get("GEMINI_API_KEY", "")

def initialize_chat(api_key, system_instruction, model_name, temperature):
    """Initializes or re-initializes the chat session."""
    global client, chat_session
    try:
        if not api_key:
            return "Please provide a valid API key!"
        
        # Initialize client
        client = genai.Client(api_key=api_key)
        
        # Configure model parameters
        config_kwargs = {"temperature": temperature}
        if system_instruction and system_instruction.strip():
            config_kwargs["system_instruction"] = system_instruction.strip()
            
        config = types.GenerateContentConfig(**config_kwargs)
        
        # Create a new chat session to maintain history
        chat_session = client.chats.create(
            model=model_name,
            config=config
        )
        return "Chat initialized successfully! Let's talk! 🤖"
    except Exception as e:
        client = None
        chat_session = None
        return f"Error initializing chat: {str(e)}"

def respond(message, chat_history, api_key, system_instruction, model_name, temperature):
    """Function to generate AI response with streaming."""
    global client, chat_session
    
    # Clean the input message
    message = message.strip()
    if not message:
        yield "", chat_history
        return
        
    # Append user message immediately
    chat_history.append({"role": "user", "content": message})
    chat_history.append({"role": "assistant", "content": ""})
    
    # Initialize if this is the very first message or if client doesn't exist
    if not client or not chat_session:
        status = initialize_chat(api_key, system_instruction, model_name, temperature)
        if not client: # Still failed to initialize
            chat_history[-1]["content"] = "⚠️ System: " + status
            yield "", chat_history
            return
            
    try:
        # Send message to Gemini with streaming
        response_stream = chat_session.send_message_stream(message)
        
        for chunk in response_stream:
            if chunk.text:
                chat_history[-1]["content"] += chunk.text
                yield "", chat_history
            
    except Exception as e:
         chat_history[-1]["content"] += f"\n\n⚠️ Error sending message: {str(e)}"
         
         # Note: if there is an auth error, we might want to reset the client
         if "API_KEY_INVALID" in str(e) or "401" in str(e):
             client = None
             chat_session = None
             
         yield "", chat_history

def reset_chat(api_key, system_instruction, model_name, temperature):
    """Resets the chat session when clear is clicked."""
    if client:
        initialize_chat(api_key, system_instruction, model_name, temperature)
    return []

# Build the UI
with gr.Blocks(theme=gr.themes.Soft(), css=".chat-container { border-radius: 12px; }") as demo:
    gr.Markdown("# 🤖 Advanced AI Assistant (Google Gemini)")
    
    with gr.Row():
        with gr.Column(scale=4):
            chat_box = gr.Chatbot(
                label="Conversation", 
                height=600, 
                show_copy_button=True,
                type="messages",
                elem_classes=["chat-container"]
            )
            
            with gr.Row():
                msg = gr.Textbox(
                    label="Type your message here",
                    placeholder="E.g., Can you explain quantum computing in simple terms?",
                    scale=5,
                    lines=2
                )
                submit_btn = gr.Button("Send ✨", variant="primary", scale=1)
            
            clear = gr.Button("🗑️ Clear Chat History", variant="secondary")

        with gr.Column(scale=1):
            gr.Markdown("### ⚙️ Settings")
            with gr.Accordion("API & Configuration", open=True):
                default_key = get_api_key()
                api_key_input = gr.Textbox(
                    label="Gemini API Key", 
                    placeholder="Paste your API key here...", 
                    type="password",
                    value=default_key
                )
                gr.Markdown("Get an API key at [Google AI Studio](https://aistudio.google.com/app/apikey).")
                
            with gr.Accordion("Model Settings", open=True):
                model_dropdown = gr.Dropdown(
                    choices=["gemini-2.5-flash", "gemini-2.5-pro", "gemini-2.0-flash", "gemini-2.0-pro-exp-02-05"],
                    value="gemini-2.5-flash",
                    label="Model"
                )
                temperature_slider = gr.Slider(
                    minimum=0.0, 
                    maximum=2.0, 
                    value=0.7, 
                    step=0.1, 
                    label="Temperature (Creativity)"
                )
                system_prompt = gr.Textbox(
                    label="System Instructions (Persona)",
                    placeholder="E.g., You are an expert Python developer talking to a beginner.",
                    lines=3
                )
            
            apply_settings = gr.Button("Apply Settings & Restart Chat")

    # Group all settings inputs for easy passing
    settings_inputs = [api_key_input, system_prompt, model_dropdown, temperature_slider]
    
    # Event listeners
    # Trigger response on Enter key or Button click
    msg.submit(
        respond, 
        inputs=[msg, chat_box] + settings_inputs, 
        outputs=[msg, chat_box]
    )
    submit_btn.click(
        respond, 
        inputs=[msg, chat_box] + settings_inputs, 
        outputs=[msg, chat_box]
    )
    
    # Clear button resets UI and internal session
    clear.click(
        reset_chat, 
        inputs=settings_inputs,
        outputs=[chat_box]
    )
    
    # Apply settings manually restarts the chat
    apply_settings.click(
        reset_chat,
        inputs=settings_inputs,
        outputs=[chat_box]
    )

if __name__ == "__main__":
    print("\nStarting Advanced Chatbot Interface...")
    print("If your browser doesn't open automatically, click the local URL below.")
    demo.launch(inbrowser=True)
