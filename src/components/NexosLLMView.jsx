import { useEffect, useState } from 'react';
import { ArrowLeft, BrainCircuit, Cpu, Upload, Send, Sparkles, Activity, Database, Server } from 'lucide-react';
import { authFetch } from '../utils/api';

export default function NexosLLMView({ onBackHome }) {
  const [dataset, setDataset] = useState(null);
  const [datasetName, setDatasetName] = useState('');
  const [training, setTraining] = useState(false);
  const [trainingJob, setTrainingJob] = useState({ status: 'idle', log: [] });
  const [prompt, setPrompt] = useState('Why will our inventory run out next week?');
  const [answer, setAnswer] = useState('NEXOS is ready. Verify the Ollama connection and prompt the local model.');
  const [temperature, setTemperature] = useState('0.2');
  const [status, setStatus] = useState({ ok: false, enabled: false, model: '', models: [], error: null });
  const [baseModel, setBaseModel] = useState('Qwen/Qwen2.5-0.5B-Instruct');
  const [epochs, setEpochs] = useState('3');
  const [busy, setBusy] = useState(false);

  const loadStatus = async () => {
    try {
      const response = await authFetch('/api/nexos/status');
      const data = await response.json();
      if (data.ok) setStatus(data.status);
      else setStatus({ ok: false, enabled: true, model: '', models: [], error: data.error || 'Status unavailable.' });
    } catch (error) {
      setStatus({ ok: false, enabled: true, model: '', models: [], error: error.message });
    }
  };

  useEffect(() => { loadStatus(); }, []);

  useEffect(() => {
    if (!training) return undefined;
    const timer = window.setInterval(async () => {
      try {
        const response = await authFetch('/api/nexos/training/status');
        const data = await response.json();
        if (data.ok) {
          setTrainingJob(data.job);
          if (!['running', 'starting'].includes(data.job.status)) setTraining(false);
        }
      } catch {}
    }, 2000);
    return () => window.clearInterval(timer);
  }, [training]);

  const selectModel = async (model) => {
    setBusy(true);
    try {
      const response = await authFetch('/api/nexos/model/select', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Model selection failed.');
      setStatus(data.status);
      setAnswer(`Selected local Ollama model: ${model}`);
    } catch (error) {
      setAnswer(error.message);
    } finally {
      setBusy(false);
    }
  };

  const uploadDataset = async () => {
    if (!dataset) { setAnswer('Please choose a JSONL training dataset first.'); return; }
    setBusy(true);
    try {
      const form = new FormData();
      form.append('file', dataset);
      const response = await authFetch('/api/nexos/training/dataset', { method: 'POST', body: form });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Dataset upload failed.');
      setDatasetName(data.dataset.path.split(/[/\\\\]/).pop());
      setAnswer(`Dataset validated: ${data.dataset.examples} examples across ${data.dataset.domains.join(', ') || 'operations domains'}.`);
    } catch (error) {
      setAnswer(error.message);
    } finally {
      setBusy(false);
    }
  };

  const startTraining = async () => {
    if (!datasetName) { setAnswer('Upload and validate a JSONL dataset first.'); return; }
    setTraining(true);
    setTrainingJob({ status: 'starting', log: [] });
    try {
      const response = await authFetch('/api/nexos/training/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataset: datasetName, base_model: baseModel, epochs: Number(epochs), batch_size: 1, learning_rate: 0.0002, max_length: 1024 }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Training failed to start.');
      setTrainingJob(data.job);
    } catch (error) {
      setTraining(false);
      setTrainingJob({ status: 'failed', error: error.message, log: [] });
      setAnswer(error.message);
    }
  };

  const generate = async () => {
    if (!prompt.trim()) { setAnswer('Enter a prompt first.'); return; }
    setBusy(true);
    setAnswer('Routing prompt and retrieving verified business data…');
    try {
      const response = await authFetch('/api/nexos/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: prompt, temperature: Number(temperature) }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'NEXOS chat failed.');
      setAnswer([
        `Responsible agent: ${data.responsible_agent}`,
        `Runtime: ${data.mode === 'ollama' ? `Ollama (${status.model})` : 'Verified deterministic fallback'}`,
        data.model_error ? `Local model note: ${data.model_error}` : '',
        '',
        data.answer,
        '',
        `Data source: ${data.data_source}`,
        `Executed actions: ${data.executed_actions.length}`,
        'Status: recommendation only; consequential actions require human approval.',
      ].filter(Boolean).join('\n'));
    } catch (error) {
      setAnswer(error.message);
    } finally {
      setBusy(false);
    }
  };

  return <main className="nexus-page-bg min-h-screen px-4 py-8 sm:px-8 text-[#091138]">
    <div className="mx-auto max-w-7xl">
      <button onClick={onBackHome} className="mb-6 inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-white/80 px-4 py-2 text-sm font-semibold hover:border-indigo-400"><ArrowLeft size={16}/> Back to Nexus Ops</button>
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div><div className="mb-2 inline-flex items-center gap-2 rounded-full bg-violet-100 px-3 py-1 text-xs font-bold text-violet-700"><Sparkles size={14}/> NEXOS AI LAB</div><h1 className="text-3xl font-extrabold sm:text-4xl">Local <span className="bg-gradient-to-r from-violet-600 to-blue-600 bg-clip-text text-transparent">NEXOS Intelligence</span></h1><p className="mt-2 max-w-2xl text-sm text-[#36416c]">Grounded enterprise chat through a local Ollama model, plus real LoRA/QLoRA fine-tuning workflows.</p></div>
        <div className="nexus-glass-card rounded-2xl px-5 py-4"><div className="text-xs text-slate-500">Ollama status</div><div className="mt-1 flex items-center gap-2 font-bold"><span className={`h-2.5 w-2.5 rounded-full ${status.ok ? 'bg-emerald-500' : 'bg-amber-500'}`}/>{status.ok ? 'Connected' : 'Unavailable'}<span className="text-xs font-normal text-slate-500">{status.model}</span></div>{status.error && <p className="mt-1 max-w-xs text-xs text-amber-700">{status.error}</p>}</div>
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        <section className="nexus-glass-card rounded-2xl p-6 lg:col-span-2"><div className="mb-5 flex items-center gap-3"><div className="rounded-xl bg-violet-100 p-3 text-violet-700"><Server/></div><div><h2 className="text-lg font-bold">Local Model</h2><p className="text-sm text-slate-500">Select an installed Ollama model</p></div></div>
          <div className="grid gap-3 sm:grid-cols-[1fr_auto]"><select value={status.model || ''} onChange={e=>selectModel(e.target.value)} disabled={busy || !status.models.length} className="rounded-xl border border-indigo-100 bg-white/80 p-3 text-sm"><option value="" disabled>{status.models.length ? 'Choose model' : 'No Ollama models found'}</option>{status.models.map(model=><option key={model} value={model}>{model}</option>)}</select><button onClick={loadStatus} className="nexus-purple-btn rounded-full px-5 py-3 text-sm font-bold text-white">Refresh</button></div>
          <div className="mt-5 rounded-xl bg-indigo-50/80 p-4 text-sm"><b>Runtime:</b> {status.base_url || 'http://localhost:11434'}<br/><b>Configured model:</b> {status.model || 'Not configured'}</div>
        </section>
        <section className="nexus-glass-card rounded-2xl p-6"><div className="mb-4 flex items-center gap-3"><div className="rounded-xl bg-sky-100 p-3 text-sky-700"><Activity/></div><div><h2 className="font-bold">Agent Routing</h2><p className="text-xs text-slate-500">Verified business data</p></div></div><ul className="space-y-2 text-sm">{['Inventory','Procurement','Transportation','Finance','Operations','Orchestrator'].map((x,i)=><li key={x} className="flex items-center gap-2"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700">{i+1}</span>{x} Agent</li>)}</ul></section>
        <section className="nexus-glass-card rounded-2xl p-6 lg:col-span-2"><div className="mb-5 flex items-center gap-3"><div className="rounded-xl bg-violet-100 p-3 text-violet-700"><BrainCircuit/></div><div><h2 className="text-lg font-bold">Local Training Workspace</h2><p className="text-sm text-slate-500">Administrator-only real PEFT training</p></div></div>
          <label className="mb-2 block text-sm font-semibold">Training dataset (.jsonl)</label><label className="flex cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed border-indigo-200 bg-white/70 p-5 hover:border-indigo-400"><Upload className="text-indigo-600"/><span className="text-sm">{dataset ? dataset.name : 'Choose instruction/response JSONL data'}</span><input type="file" accept=".jsonl,application/json" className="hidden" onChange={e=>setDataset(e.target.files?.[0]||null)}/></label>
          <div className="mt-4 grid gap-3 sm:grid-cols-3"><input value={baseModel} onChange={e=>setBaseModel(e.target.value)} className="rounded-xl border border-indigo-100 bg-white p-3 text-sm" placeholder="Hugging Face base model"/><input type="number" min="1" max="100" value={epochs} onChange={e=>setEpochs(e.target.value)} className="rounded-xl border border-indigo-100 bg-white p-3 text-sm" placeholder="Epochs"/><button onClick={uploadDataset} disabled={busy} className="nexus-purple-btn rounded-xl px-4 py-3 text-sm font-bold text-white">Validate Dataset</button></div>
          <button onClick={startTraining} disabled={training || busy} className="nexus-purple-btn mt-5 inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-bold text-white disabled:opacity-60"><Cpu size={16}/>{training?'Training locally…':'Start LoRA/QLoRA training'}</button>
          {trainingJob.status !== 'idle' && <div className="mt-4 rounded-xl border border-indigo-100 bg-white/70 p-4"><div className="text-xs font-bold">Training: {trainingJob.status}</div>{trainingJob.progress && <p className="mt-1 text-xs text-slate-600">{trainingJob.progress}</p>}{trainingJob.error && <p className="mt-1 text-xs text-red-700">{trainingJob.error}</p>}<pre className="mt-2 max-h-36 overflow-auto whitespace-pre-wrap text-xs text-slate-600">{trainingJob.log?.slice(-12).join('\n')}</pre></div>}
        </section>
        <section className="nexus-glass-card rounded-2xl p-6"><div className="mb-4 flex items-center gap-3"><div className="rounded-xl bg-sky-100 p-3 text-sky-700"><Database/></div><div><h2 className="font-bold">Training Format</h2><p className="text-xs text-slate-500">Enterprise JSONL</p></div></div><pre className="overflow-auto rounded-xl bg-slate-50 p-3 text-xs">{'{ "domain":"inventory",\n  "instruction":"Why is stock low?",\n  "response":"Explain verified risk..." }'}</pre><p className="mt-3 text-xs leading-relaxed text-slate-600">Ollama performs inference. LoRA/QLoRA training uses Hugging Face Transformers and PEFT. Adapters remain local; import instructions are in the setup guide.</p></section>
        <section className="nexus-glass-card rounded-2xl p-6 lg:col-span-3"><div className="mb-4 flex items-center gap-3"><div className="rounded-xl bg-blue-100 p-3 text-blue-700"><Sparkles/></div><div><h2 className="text-lg font-bold">NEXOS Local Chat</h2><p className="text-sm text-slate-500">Prompt with live verified Nexus operations data</p></div></div><div className="grid gap-4 md:grid-cols-[1fr_180px]"><textarea value={prompt} onChange={e=>setPrompt(e.target.value)} rows={3} className="w-full resize-y rounded-xl border border-indigo-100 bg-white/80 p-4 text-sm outline-none focus:border-indigo-400" placeholder="Ask NEXOS…"/><div><label className="mb-2 block text-xs font-semibold">Temperature</label><input type="number" min="0" max="2" step="0.1" value={temperature} onChange={e=>setTemperature(e.target.value)} className="w-full rounded-lg border border-indigo-100 bg-white p-3 text-sm"/><button onClick={generate} disabled={busy} className="nexus-purple-btn mt-3 flex w-full items-center justify-center gap-2 rounded-full px-4 py-3 text-sm font-bold text-white"><Send size={15}/> Ask NEXOS</button></div></div><div className="mt-4 rounded-xl border border-indigo-100 bg-white/70 p-4"><div className="mb-2 text-xs font-bold uppercase tracking-wide text-indigo-600">Model output / status</div><p className="whitespace-pre-wrap text-sm leading-relaxed">{answer}</p></div></section>
      </div>
    </div>
  </main>;
}
