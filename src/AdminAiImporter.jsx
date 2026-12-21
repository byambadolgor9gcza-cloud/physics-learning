import React, { useState } from 'react';
import { Sparkles, Upload, FileText, CheckCircle2, AlertCircle, Loader2, Download } from 'lucide-react';

export default function AdminAiImporter({ onQuestionsExtracted }) {
  const [file, setFile] = useState(null);
  const [curriculum, setCurriculum] = useState('National'); // 'National' | 'IGCSE' | 'AS' | 'A Level'
  const [gradeOrLevel, setGradeOrLevel] = useState('10-р анги');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [results, setResults] = useState([]);

  const apiKey = import.meta.env.VITE_GEMINI_API_KEY;

  // Файлыг Base64 болгох туслах функц
  const fileToBase64 = (file) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve(reader.result.split(',')[1]);
      reader.onerror = (err) => reject(err);
    });

  // Gemini API дуудаж PDF унших & ангилах
  const handleAnalyzePdf = async () => {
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

    try {
      const base64Data = await fileToBase64(file);

      const prompt = `
Чи бол физикийн багш, шалгалтын материал ангилагч AI.
Өгөгдсөн PDF файл доторх физикийн бүх сонгох тест (mcq) болон бодлого (problem)-уудыг уншиж, доорх JSON массив бүтцээр буцаа.
Ямар ч илүү тайлбар, markdown (\`\`\`json) бичилгүй ЗӨВХӨН цэвэр JSON массив буцаа.

Хөтөлбөр: ${curriculum}
Анги/Түвшин: ${gradeOrLevel}

JSON бүтэц:
[
  {
    "curriculum_type": "${curriculum}",
    "grade_or_level": "${gradeOrLevel}",
    "topic": "Тохирох сэдвийн нэр (жнь: Жигд хувьсах хөдөлгөөн, Kinematics, Electricity)",
    "question_type": "mcq эсвэл problem",
    "question_text": "Асуулт эсвэл бодлогын бүтэн өгүүлбэр",
    "option_a": "Сонголт A (problem бол хоосон)",
    "option_b": "Сонголт B",
    "option_c": "Сонголт C",
    "option_d": "Сонголт D",
    "correct_answer": "Зөв хариу (жнь: A эсвэл 13.5)",
    "explanation": "Товч бөгөөд ойлгомжтой бодолтын тайлбар"
  }
]`;

      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  { text: prompt },
                  {
                    inline_data: {
                      mime_type: 'application/pdf',
                      data: base64Data,
                    },
                  },
                ],
              },
            ],
            generationConfig: {
              temperature: 0.2,
              responseMimeType: 'application/json',
            },
          }),
        }
      );

      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData?.error?.message || 'Gemini API алдаа заалаа.');
      }

      const data = await response.json();
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
      const parsed = JSON.parse(rawText);

      if (Array.isArray(parsed) && parsed.length > 0) {
        setResults(parsed);
        if (onQuestionsExtracted) {
          onQuestionsExtracted(parsed);
        }
      } else {
        setError('Энэ файлаас асуулт олдсонгүй. Илүү цэвэрхэн эсвэл цөөн хуудастай PDF оруулж үзнэ үү.');
      }
    } catch (err) {
      setError(`Алдаа гарлаа: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  // Ангилсан асуултуудыг CSV болгон татаж авах
  const handleDownloadCsv = () => {
    if (results.length === 0) return;
    const headers = [
      'curriculum_type',
      'grade_or_level',
      'topic',
      'question_type',
      'question_text',
      'option_a',
      'option_b',
      'option_c',
      'option_d',
      'correct_answer',
      'explanation',
    ];
    const csvRows = [
      headers.join(','),
      ...results.map((q) =>
        headers.map((h) => `"${String(q[h] ?? '').replace(/"/g, '""')}"`).join(',')
      ),
    ];
    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `physics_ai_questions_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-white rounded-2xl border border-indigo-100 shadow-sm p-6 space-y-5">
      <div className="flex items-center gap-3">
        <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600">
          <Sparkles className="w-6 h-6" />
        </div>
        <div>
          <h3 className="text-lg font-bold text-slate-900">
            AI PDF Уншигч & Автомат Ангилагч (Gemini)
          </h3>
          <p className="text-sm text-slate-500">
            PDF файлаа оруулахад тест, бодлогуудыг автоматаар ялгаж сэдвээр ангилна.
          </p>
        </div>
      </div>

      {/* Тохиргоо */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Хөтөлбөр</label>
          <select
            value={curriculum}
            onChange={(e) => {
              setCurriculum(e.target.value);
              if (e.target.value === 'National') setGradeOrLevel('10-р анги');
              else setGradeOrLevel(e.target.value);
            }}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
          >
            <option value="National">Үндэсний хөтөлбөр</option>
            <option value="IGCSE">Cambridge IGCSE</option>
            <option value="AS">Cambridge AS Level</option>
            <option value="A Level">Cambridge A Level</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Анги / Түвшин</label>
          <input
            type="text"
            value={gradeOrLevel}
            onChange={(e) => setGradeOrLevel(e.target.value)}
            placeholder="жнь: 10-р анги эсвэл 9702 Paper 1"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
          />
        </div>
      </div>

      {/* Файл сонгох хэсэг */}
      <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-200 hover:border-indigo-400 rounded-2xl p-6 cursor-pointer transition bg-slate-50/50">
        <Upload className="w-8 h-8 text-indigo-500 mb-2" />
        <span className="text-sm font-medium text-slate-700">
          {file ? file.name : 'PDF файл сонгох (энд дарна уу)'}
        </span>
        <span className="text-xs text-slate-400 mt-1">Зөвлөмж: 10–20 хуудсаар хувааж оруулбал хурдан</span>
        <input
          type="file"
          accept="application/pdf"
          className="hidden"
          onChange={(e) => setFile(e.target.files?.[0] || null)}
        />
      </label>

      {/* Алдаа */}
      {error && (
        <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-100 p-3 text-sm text-red-700">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Товч */}
      <button
        onClick={handleAnalyzePdf}
        disabled={loading || !file}
        className="w-full flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-semibold py-3 transition"
      >
        {loading ? (
          <>
            <Loader2 className="w-5 h-5 animate-spin" />
            AI PDF-ийг уншиж, ангилж байна...
          </>
        ) : (
          <>
            <Sparkles className="w-5 h-5" />
            AI-аар уншиж ангилах
          </>
        )}
      </button>

      {/* Үр дүн */}
      {results.length > 0 && (
        <div className="space-y-3 pt-4 border-t border-slate-100">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-emerald-700 font-semibold text-sm">
              <CheckCircle2 className="w-5 h-5" />
              Нийт {results.length} асуулт амжилттай ангилагдлаа!
            </div>
            <button
              onClick={handleDownloadCsv}
              className="flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
            >
              <Download className="w-4 h-4" />
              CSV татах
            </button>
          </div>

          <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
            {results.map((q, idx) => (
              <div key={idx} className="p-3 rounded-xl border border-slate-100 bg-slate-50 text-sm">
                <div className="flex items-center gap-2 mb-1">
                  <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-indigo-100 text-indigo-700">
                    {q.question_type === 'mcq' ? 'Тест' : 'Бодлого'}
                  </span>
                  <span className="text-xs text-slate-500 font-medium">{q.topic}</span>
                </div>
                <p className="text-slate-800 font-medium">{q.question_text}</p>
                <p className="text-xs text-emerald-700 mt-1">
                  Хариу: <b>{q.correct_answer}</b> {q.explanation ? `— ${q.explanation}` : ''}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
