"""Tiny character-level causal Transformer language model trained from scratch.
Usage: python nexos_llm/train.py --data nexos_llm/sample.txt --steps 500
"""
import argparse, json, math, os
from pathlib import Path
import torch
from torch import nn

class TinyGPT(nn.Module):
    def __init__(self, vocab_size, block_size=128, n_embd=128, n_head=4, n_layer=3):
        super().__init__()
        self.block_size = block_size
        self.token_emb = nn.Embedding(vocab_size, n_embd)
        self.pos_emb = nn.Embedding(block_size, n_embd)
        layer = nn.TransformerEncoderLayer(d_model=n_embd, nhead=n_head, dim_feedforward=4*n_embd, batch_first=True, activation='gelu')
        self.blocks = nn.TransformerEncoder(layer, num_layers=n_layer)
        self.norm = nn.LayerNorm(n_embd)
        self.head = nn.Linear(n_embd, vocab_size)
    def forward(self, idx, targets=None):
        b, t = idx.shape
        pos = torch.arange(t, device=idx.device)
        x = self.token_emb(idx) + self.pos_emb(pos)[None, :, :]
        mask = torch.triu(torch.ones(t, t, device=idx.device), diagonal=1).bool()
        logits = self.head(self.norm(self.blocks(x, mask=mask)))
        loss = nn.functional.cross_entropy(logits.reshape(-1, logits.size(-1)), targets.reshape(-1)) if targets is not None else None
        return logits, loss

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--data', default='nexos_llm/sample.txt'); ap.add_argument('--steps', type=int, default=500); ap.add_argument('--batch-size', type=int, default=32); ap.add_argument('--block-size', type=int, default=128); ap.add_argument('--lr', type=float, default=3e-4); ap.add_argument('--out', default='nexos_llm/checkpoint.pt'); args = ap.parse_args()
    text = Path(args.data).read_text(encoding='utf-8'); chars = sorted(set(text)); stoi = {c:i for i,c in enumerate(chars)}; itos = {i:c for c,i in stoi.items()}
    data = torch.tensor([stoi[c] for c in text], dtype=torch.long); split = int(.9*len(data)); train, val = data[:split], data[split:]
    device = 'cuda' if torch.cuda.is_available() else 'cpu'; model = TinyGPT(len(chars), args.block_size).to(device); opt = torch.optim.AdamW(model.parameters(), lr=args.lr)
    def batch(source):
        ix = torch.randint(max(1,len(source)-args.block_size), (args.batch_size,)); x=torch.stack([source[i:i+args.block_size] for i in ix]); y=torch.stack([source[i+1:i+args.block_size+1] for i in ix]); return x.to(device),y.to(device)
    model.train()
    for step in range(args.steps):
        x,y=batch(train); _,loss=model(x,y); opt.zero_grad(); loss.backward(); torch.nn.utils.clip_grad_norm_(model.parameters(),1.0); opt.step()
        if step%50==0: print(f'step {step}/{args.steps} train_loss={loss.item():.4f}')
    model.eval(); Path(args.out).parent.mkdir(parents=True,exist_ok=True); torch.save({'model':model.state_dict(),'vocab':chars,'config':{'block_size':args.block_size}},args.out)
    Path(args.out+'.vocab.json').write_text(json.dumps(chars),encoding='utf-8'); print(f'Saved checkpoint: {args.out} | vocab={len(chars)} | device={device}')
if __name__=='__main__': main()
