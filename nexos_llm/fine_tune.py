"""LoRA/QLoRA fine-tuning for compatible Hugging Face causal language models.

This script performs real PEFT training. Ollama must import the resulting model
through its own compatible workflow; LoRA adapters can be merged with the base
model for GGUF conversion.
"""
import argparse
import json
from pathlib import Path


def parse_args():
    parser = argparse.ArgumentParser()
    parser.add_argument("--data", required=True)
    parser.add_argument("--base-model", required=True)
    parser.add_argument("--output-dir", required=True)
    parser.add_argument("--epochs", type=int, default=3)
    parser.add_argument("--batch-size", type=int, default=1)
    parser.add_argument("--learning-rate", type=float, default=2e-4)
    parser.add_argument("--max-length", type=int, default=1024)
    parser.add_argument("--gradient-accumulation", type=int, default=8)
    parser.add_argument("--r", type=int, default=16)
    parser.add_argument("--alpha", type=int, default=32)
    parser.add_argument("--qlora", action="store_true")
    return parser.parse_args()


def main():
    args = parse_args()
    try:
        import torch
        from datasets import Dataset
        from transformers import AutoModelForCausalLM, AutoTokenizer, TrainingArguments, Trainer
        from peft import LoraConfig, get_peft_model, prepare_model_for_kbit_training
    except ImportError as exc:
        raise SystemExit(
            "Fine-tuning dependencies missing. Install transformers, datasets, peft, accelerate "
            "and, for QLoRA, bitsandbytes. " + str(exc)
        )

    data_path = Path(args.data)
    rows = []
    for line_no, line in enumerate(data_path.open("r", encoding="utf-8"), 1):
        if not line.strip():
            continue
        row = json.loads(line)
        instruction = str(row.get("instruction") or row.get("prompt") or "").strip()
        response = str(row.get("response") or row.get("output") or "").strip()
        domain = str(row.get("domain") or "operations").strip()
        if not instruction or not response:
            raise SystemExit(f"Invalid JSONL training example on line {line_no}.")
        rows.append({
            "text": (
                "<|im_start|>system\n"
                f"You are NEXOS, an enterprise {domain} assistant. "
                "Use verified operational data and never invent business facts."
                "<|im_end|>\n"
                f"<|im_start|>user\n{instruction}<|im_end|>\n"
                f"<|im_start|>assistant\n{response}<|im_end|>"
            )
        })
    if not rows:
        raise SystemExit("Training dataset contains no examples.")

    tokenizer = AutoTokenizer.from_pretrained(args.base_model)
    if tokenizer.pad_token is None:
        tokenizer.pad_token = tokenizer.eos_token

    model_kwargs = {"device_map": "auto"}
    if args.qlora:
        from transformers import BitsAndBytesConfig
        model_kwargs["quantization_config"] = BitsAndBytesConfig(
            load_in_4bit=True,
            bnb_4bit_quant_type="nf4",
            bnb_4bit_use_double_quant=True,
            bnb_4bit_compute_dtype=torch.bfloat16,
        )
    model = AutoModelForCausalLM.from_pretrained(args.base_model, **model_kwargs)
    if args.qlora:
        model = prepare_model_for_kbit_training(model)
    lora = LoraConfig(
        r=args.r,
        lora_alpha=args.alpha,
        lora_dropout=0.05,
        bias="none",
        task_type="CAUSAL_LM",
        target_modules=["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"],
    )
    model = get_peft_model(model, lora)
    model.print_trainable_parameters()

    dataset = Dataset.from_list(rows)

    def tokenize(example):
        result = tokenizer(
            example["text"],
            truncation=True,
            max_length=args.max_length,
            padding="max_length",
        )
        result["labels"] = result["input_ids"].copy()
        return result

    tokenized = dataset.map(tokenize, remove_columns=["text"])
    output_dir = Path(args.output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)
    training_args = TrainingArguments(
        output_dir=str(output_dir),
        num_train_epochs=args.epochs,
        per_device_train_batch_size=args.batch_size,
        gradient_accumulation_steps=args.gradient_accumulation,
        learning_rate=args.learning_rate,
        logging_steps=1,
        save_strategy="epoch",
        save_total_limit=3,
        fp16=torch.cuda.is_available() and not torch.cuda.is_bf16_supported(),
        bf16=torch.cuda.is_available() and torch.cuda.is_bf16_supported(),
        report_to=[],
    )
    trainer = Trainer(model=model, args=training_args, train_dataset=tokenized)
    trainer.train()
    trainer.save_model(str(output_dir))
    tokenizer.save_pretrained(str(output_dir))
    (output_dir / "TRAINING_COMPLETE.json").write_text(
        json.dumps({
            "base_model": args.base_model,
            "method": "QLoRA" if args.qlora else "LoRA",
            "examples": len(rows),
            "epochs": args.epochs,
        }, indent=2),
        encoding="utf-8",
    )
    print(f"Saved PEFT LoRA adapter and tokenizer: {output_dir}")


if __name__ == "__main__":
    main()
