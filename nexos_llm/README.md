# NEXOS Local LLM and Fine-Tuning

Ollama provides local inference. The legacy `train.py` trains a small educational
Transformer from random initialization. `fine_tune.py` performs real LoRA/QLoRA
PEFT fine-tuning of a compatible Hugging Face causal language model.

## Setup
```bash
python -m pip install -r nexos_llm/requirements.txt
```

## Train
```bash
python nexos_llm/train.py --data nexos_llm/sample.txt --steps 500
python nexos_llm/fine_tune.py --data nexos_llm/enterprise_sample.jsonl --base-model Qwen/Qwen2.5-0.5B-Instruct --output-dir nexos_llm/checkpoints/nexos-lora --epochs 3
```

## Windows Ollama setup
1. Install Ollama from https://ollama.com/download/windows and start it.
2. Download a model appropriate for the PC:
   ```powershell
   ollama pull qwen2.5:3b
   ollama run qwen2.5:3b
   ```
3. Copy `.env.example` to `.env` and set `OLLAMA_BASE_URL`, `OLLAMA_MODEL`, and `NEXOS_AI_ENABLED=true`.
4. Install backend dependencies and start the app:
   ```powershell
   py -3 -m pip install -r requirements.txt
   npm install
   npm run build
   py -3 app.py
   ```
5. Open `http://localhost:5000`, sign in, open NEXOS AI Lab, refresh Ollama status, and select the model.

## Fine-tuning hardware
- CPU: possible on small models, but slow.
- NVIDIA GPU: 8 GB VRAM is suitable for a 0.5B LoRA run; 12 GB or more is safer for 4-bit QLoRA.
- Install fine-tuning packages:
  ```powershell
  py -3 -m pip install -r nexos_llm/requirements.txt
  ```
- Prepare a UTF-8 JSONL file with `instruction`/`response` or `prompt`/`output` fields.
- Use the UI Administrator training controls or the `fine_tune.py` command above.
- Checkpoints and adapters are written below `nexos_llm/checkpoints/`.

## Importing a trained model into Ollama
LoRA adapters are not directly runnable by Ollama as a standalone model. Convert or merge the
adapter into a compatible base model using an appropriate Transformers/Llama.cpp GGUF workflow,
place the resulting GGUF file beside a Modelfile, then import it locally:

```powershell
ollama create nexos-enterprise -f Modelfile
ollama list
```

Set `OLLAMA_MODEL=nexos-enterprise` or select the imported model in NEXOS AI Lab. Ollama
does not train or create the PEFT adapters; it only serves compatible local models.

Replace `sample.txt` with a UTF-8 text corpus you own or have permission to use. The script saves weights to `nexos_llm/checkpoint.pt` and the character vocabulary beside it. Training on a tiny sample is for demonstration only; generated text will be limited and may be incoherent. The website page is an added frontend module and does not currently call this script automatically; connect it to a dedicated Python API before production use.
