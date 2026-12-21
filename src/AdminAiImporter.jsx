import React, { useState } from 'react';
import { Upload, Sparkles, Loader2, CheckCircle2, AlertCircle, Download, Image as ImageIcon } from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';

// PDF.js worker-ийг CDN-ээс ачаалах
pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;

export default function AdminAiImporter({ onQuestionsExtracted }) {
  const [file, setFile] = useState(null);
  const [curriculum, setCurriculum] = useState('Cambridge AS & A Level Physics (9702)');
  const [level, setLevel] = useState('AS Level (Paper 1)');
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const [results, setResults] = useState([]);

  const apiKey = import.meta.env.VITE_GEMINI_API_KEY;

  // Зураг тайрч (Crop) base64 болгох туслах функц
  const cropImageFromCanvas = (sourceCanvas, box) => {
    if (!box || box.length !== 4) return null;
    const [ymin, xmin, ymax, xmax] = box;
    const sw = sourceCanvas.width;
    const sh = sourceCanvas.height;

    const sx = (xmin / 1000) * sw;
    const sy = (ymin / 1000) * sh;
    const cw = Math.max(1, ((xmax - xmin) / 1000) * sw);
    const ch = Math.max(1, ((ymax - ymin) / 1000) * sh);

    const cropCanvas = document.createElement('canvas');
    cropCanvas.width = cw;
    cropCanvas.height = ch;
    const ctx = cropCanvas.getContext('2d');
    ctx.drawImage(sourceCanvas, sx, sy, cw, ch, 0, 0, cw, ch);
    return cropCanvas.toDataURL('image/png', 0.9);
  };

  const handleFileChange = (e) => {
    const selected = e.target.files?.[0];
    if (selected && selected.type === 'application/pdf') {
      setFile(selected);
      setError('');
      setResults([]);
    }
  };

  const processPdfWithVision = async () => {
    if (!file) {
      setError('Эхлээд PDF файлаа сонгоно уу.');
      return;
    }
    if (!apiKey) {
      setError('Vercel дээр VITE_GEMINI_API_KEY тохируулаагүй байна. Settings -> Environment Variables хэсэгт нэмнэ үү.');
      return;
    }

    setLoading(true);
    setError('');
    setResults([]);
    const allExtracted = [];

    try {
      const arrayBuffer = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      const totalPages = pdf.numPages;

      for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
        setProgress(`Хуудас ${pageNum} / ${totalPages} уншиж, зураг/график ялгаж байна...`);

        const page = await pdf.getPage(pageNum);
        const viewport = page.getViewport({ scale: 2.0 }); // Өндөр нягтаршил
        const canvas = document.createElement('canvas');
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const ctx = canvas.getContext('2d');
        await page.render({ canvasContext: ctx, viewport }).promise;

        const base64Image = canvas.toDataURL('image/jpeg', 0.85).split(',')[1];

        const prompt = `
Та бол физикийн шалгалтын PDF хуудаснаас асуултуудыг текст болон зураг/графиктай нь бүрэн задалдаг AI туслах.
Хөтөлбөр: ${curriculum}, Түвшин: ${level}.

Энэ хуудсан дээр байгаа БҮХ асуултуудыг дараах JSON массиваар буцаа (өөр илүү текст бичихгүй):
[
  {
    "number": "1",
    "topic": "Cambridge 9702 сэдвийн нэр (жишээ нь: Kinematics, Dynamics, Waves, Electricity гэх мэт)",
    "question": "Асуултын бүтэн өгүүлбэр (томьёог LaTeX эсвэл энгийн текстээр)",
    "options": ["A сонголт", "B сонголт", "C сонголт", "D сонголт"],
    "correct_answer": "0",
    "explanation": "Монгол хэл дээрх товч тайлбар/бодолт",
    "has_image": true эсвэл false,
    "image_box": [ymin, xmin, ymax, xmax]
  }
]

Анхаарах:
- Хэрэв асуултад диаграмм, график, хэлхээний зураг байгаа бол "has_image": true болгож, яг тэр зургийн байршлыг 0-1000 масштабаар "image_box": [ymin, xmin, ymax, xmax] гэж заавал өгнө үү.
- Зураггүй бол "has_image": false, "image_box": null.
- Хэрэв энэ хуудас нь нүүр хуудас эсвэл Data/Formulae хуудас бөгөөд асуултгүй бол хоосон [] буцаа.
`;

        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [
                {
                  parts: [
                    { text: prompt },
                    { inlineData: { mimeType: 'image/jpeg', data: base64Image } },
                  ],
                },
              ],
              generationConfig: { responseMimeType: 'application/json' },
            }),
          }
        );

        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error?.message || `Хуудас ${pageNum} дээр алдаа гарлаа`);
        }

        const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
        let parsed = [];
        try {
          parsed = JSON.parse(rawText);
        } catch {
          parsed = [];
        }

        if (Array.isArray(parsed)) {
          const withCroppedImages = parsed.map((q) => {
            let croppedUrl = '';
            if (q.has_image && Array.isArray(q.image_box) && q.image_box.length === 4) {
              croppedUrl = cropImageFromCanvas(canvas, q.image_box);
            }
            return {
              ...q,
              page: pageNum,
              image_url: croppedUrl,
            };
          });
          allExtracted.push(...withCroppedImages);
          setResults([...allExtracted]);
        }
      }

      setProgress(`Амжилттай дууслаа! Нийт ${allExtracted.length} асуулт ялгагдлаа.`);
      if (onQuestionsExtracted && allExtracted.length > 0) {
        onQuestionsExtracted(allExtracted);
      }
    } catch (err) {
      setError(`Алдаа гарлаа: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const downloadJson = () => {
    const blob = new Blob([JSON.stringify(results, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${file?.name?.replace('.pdf', '') || 'questions'}_with_images.json`;
    a.click();
  };

  return (
    <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-extrabold text-[#0F294A]">
              AI PDF Уншигч — Зураг & График Автомат Ялгагч
            </h3>
            <p className="text-xs text-slate-500">
              PDF файлаас тест, бодлого, зураг, графикийг яг эх файл дээрх шигээр тайрч сэдвээр ангилна.
            </p>
          </div>
        </div>
        {results.length > 0 && (
          <button
            type="button"
            onClick={downloadJson}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold hover:bg-emerald-100"
          >
            <Download className="w-4 h-4" />
            Зурагтай JSON татах ({results.length})
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-bold text-slate-600 mb-1">Хөтөлбөр</label>
          <select
            value={curriculum}
            onChange={(e) => setCurriculum(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
          >
            <option>Cambridge AS & A Level Physics (9702)</option>
            <option>Cambridge IGCSE Physics</option>
            <option>Үндэсний хөтөлбөр</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-600 mb-1">Анги / Түвшин</label>
          <input
            value={level}
            onChange={(e) => setLevel(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
          />
        </div>
      </div>

      <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-200 rounded-2xl p-6 cursor-pointer hover:bg-slate-50 transition">
        <Upload className="w-6 h-6 text-indigo-500 mb-2" />
        <span className="text-sm font-bold text-slate-700">
          {file ? file.name : 'PDF файлаа энд дарж сонгоно уу'}
        </span>
        <span className="text-xs text-slate-400 mt-1">
          Хуудас бүр дээрх зураг, графикийг автоматаар тайрч асуултанд хавсаргана
        </span>
        <input type="file" accept=".pdf" onChange={handleFileChange} className="hidden" />
      </label>

      {error && (
        <div className="flex items-start gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {progress && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-semibold">
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
          <span>{progress}</span>
        </div>
      )}

      <button
        type="button"
        disabled={loading || !file}
        onClick={processPdfWithVision}
        className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white font-bold text-sm flex items-center justify-center gap-2 transition"
      >
        {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
        {loading ? 'Уншиж, зураг тайрч байна...' : 'AI-аар зураг, графиктай бүрэн уншиж ангилах'}
      </button>

      {/* Урьдчилж харах хэсэг */}
      {results.length > 0 && (
        <div className="space-y-3 pt-2 max-h-96 overflow-y-auto">
          <h4 className="text-xs font-extrabold text-slate-500 uppercase tracking-wider">
            Ялгагдсан асуултууд ({results.length})
          </h4>
          {results.map((q, idx) => (
            <div key={idx} className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="px-2 py-0.5 rounded-lg bg-indigo-100 text-indigo-700 text-[11px] font-bold">
                  {q.topic}
                </span>
                <span className="text-[11px] text-slate-400">
                  Хуудас {q.page} • #{q.number}
                </span>
              </div>
              <p className="text-xs font-semibold text-slate-800">{q.question}</p>
              {q.image_url && (
                <div className="bg-white p-2 rounded-lg border border-slate-200 inline-block">
                  <div className="flex items-center gap-1 text-[10px] text-emerald-600 font-bold mb-1">
                    <ImageIcon className="w-3 h-3" /> Тайрч авсан зураг / график
                  </div>
                  <img src={q.image_url} alt={`Q${q.number}`} className="max-h-40 rounded object-contain" />
                </div>
              )}
              <div className="grid grid-cols-2 gap-1.5 text-[11px] text-slate-600">
                {q.options?.map((opt, i) => (
                  <div key={i} className="bg-white px-2 py-1 rounded border border-slate-100">
                    <span className="font-bold">{String.fromCharCode(65 + i)}.</span> {opt}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
