import React, { useState, useEffect, useMemo } from 'react';
import AdminAiImporter from './AdminAiImporter';
import {
  Atom,
  BookOpen,
  GraduationCap,
  Award,
  CheckCircle2,
  XCircle,
  Clock,
  ArrowRight,
  ArrowLeft,
  ChevronRight,
  LogIn,
  LogOut,
  UserPlus,
  User,
  Shield,
  LayoutDashboard,
  Users,
  Layers,
  HelpCircle,
  FileSpreadsheet,
  FileText,
  Database,
  Search,
  Plus,
  Trash2,
  Edit3,
  Check,
  AlertTriangle,
  RotateCcw,
  Download,
  Upload,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  TrendingUp,
  Target,
  Flame,
  Sparkles,
  Copy,
  CheckCheck,
  Filter,
  SlidersHorizontal,
  ArrowUp,
  ArrowDown,
  Calculator,
  BookMarked,
  Info,
  KeyRound
} from 'lucide-react';

// ============================================================================
// 1. CONSTANTS & AUTHORIZED ADMIN CONFIG
// ============================================================================
const AUTHORIZED_ADMIN_EMAIL = 'bymba.ts1@gmail.com';

const NATIONAL_GRADES = [
  '6-р анги',
  '7-р анги',
  '8-р анги',
  '9-р анги',
  '10-р анги',
  '11-р анги',
  '12-р анги'
];

const INTERNATIONAL_LEVELS = [
  'Cambridge IGCSE Physics',
  'Cambridge AS Level Physics (9702)',
  'Cambridge A Level Physics (9702)'
];

// ============================================================================
// 2. PRODUCTION-READY SUPABASE POSTGRESQL SCHEMA, RLS & RPC SQL
// ============================================================================
const SUPABASE_SQL_MIGRATION = `-- ============================================================================
-- PHYSICS LEARNING PLATFORM - COMPLETE SUPABASE POSTGRESQL SCHEMA & RLS
-- ============================================================================

-- 1. PROFILES TABLE
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  curriculum_type TEXT NOT NULL CHECK (curriculum_type IN ('international', 'national')),
  grade_or_level TEXT NOT NULL,
  class_name TEXT,
  role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'admin')),
  allow_all_curricula BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. CURRICULA TABLE
CREATE TABLE public.curricula (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  curriculum_type TEXT NOT NULL CHECK (curriculum_type IN ('international', 'national')),
  description TEXT
);

-- 3. TOPICS TABLE
CREATE TABLE public.topics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  curriculum_id UUID REFERENCES public.curricula(id) ON DELETE CASCADE,
  curriculum_type TEXT NOT NULL CHECK (curriculum_type IN ('international', 'national')),
  grade_or_level TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  order_index INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. QUESTIONS TABLE (MCQ & NUMERICAL/OPEN PROBLEMS)
CREATE TABLE public.questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  topic_id UUID NOT NULL REFERENCES public.topics(id) ON DELETE CASCADE,
  question_type TEXT NOT NULL CHECK (question_type IN ('mcq', 'problem')),
  question_text TEXT NOT NULL,
  formula_hint TEXT,
  image_url TEXT,
  options JSONB, -- ["Option A", "Option B", "Option C", "Option D"]
  correct_answer TEXT NOT NULL, -- Option index (0-3) or numeric/text value
  explanation TEXT NOT NULL,
  numerical_tolerance NUMERIC DEFAULT 0.02,
  unit TEXT,
  difficulty TEXT DEFAULT 'Дунд',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. EXERCISE ATTEMPTS TABLE
CREATE TABLE public.exercise_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  topic_id UUID NOT NULL REFERENCES public.topics(id) ON DELETE CASCADE,
  exercise_type TEXT NOT NULL CHECK (exercise_type IN ('mcq', 'problem')),
  score NUMERIC NOT NULL,
  total_questions INTEGER NOT NULL,
  correct_answers INTEGER NOT NULL,
  percentage NUMERIC NOT NULL,
  time_spent INTEGER NOT NULL, -- seconds
  needs_manual_review BOOLEAN DEFAULT FALSE,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. ATTEMPT ANSWERS TABLE
CREATE TABLE public.attempt_answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id UUID NOT NULL REFERENCES public.exercise_attempts(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  submitted_answer TEXT,
  is_correct BOOLEAN,
  points_awarded NUMERIC NOT NULL DEFAULT 0
);

-- 7. LEARNING MATERIALS TABLE
CREATE TABLE public.learning_materials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  topic_id UUID NOT NULL REFERENCES public.topics(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  file_url TEXT,
  content_text TEXT,
  material_type TEXT NOT NULL CHECK (material_type IN ('formula_sheet', 'pdf', 'notes')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. ACHIEVEMENTS TABLE
CREATE TABLE public.achievements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  achievement_type TEXT NOT NULL,
  achieved_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(student_id, achievement_type)
);

-- ============================================================================
-- SECURITY & ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.topics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exercise_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attempt_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learning_materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.achievements ENABLE ROW LEVEL SECURITY;

-- Helper function to verify admin securely via auth.uid() & allowlisted email
CREATE OR REPLACE FUNCTION public.is_authorized_admin()
RETURNS BOOLEAN LANGUAGE SQL SECURITY DEFINER AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'admin'
      AND email = 'bymba.ts1@gmail.com'
      AND is_active = TRUE
  );
$$;

-- Profiles Policies
CREATE POLICY "Students read own profile" ON public.profiles
  FOR SELECT USING (auth.uid() = id OR public.is_authorized_admin());

CREATE POLICY "Students update own safe fields" ON public.profiles
  FOR UPDATE USING (auth.uid() = id)
  WITH CHECK (role = 'student' AND email <> 'bymba.ts1@gmail.com');

CREATE POLICY "Admin full profile access" ON public.profiles
  FOR ALL USING (public.is_authorized_admin());

-- Topics Policies (Students see only their registered curriculum/grade unless permitted)
CREATE POLICY "Students read permitted topics" ON public.topics
  FOR SELECT USING (
    public.is_authorized_admin() OR (
      is_active = TRUE AND EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = auth.uid() AND p.is_active = TRUE
          AND (p.allow_all_curricula = TRUE OR (p.curriculum_type = topics.curriculum_type AND p.grade_or_level = topics.grade_or_level))
      )
    )
  );

CREATE POLICY "Admin manage topics" ON public.topics
  FOR ALL USING (public.is_authorized_admin());

-- Questions View (Hide correct_answer from direct student SELECT)
CREATE VIEW public.student_questions_view AS
SELECT id, topic_id, question_type, question_text, formula_hint, image_url, options, unit, difficulty
FROM public.questions WHERE is_active = TRUE;

CREATE POLICY "Admin manage questions" ON public.questions
  FOR ALL USING (public.is_authorized_admin());

-- Attempts & Answers Policies
CREATE POLICY "Students view own attempts" ON public.exercise_attempts
  FOR SELECT USING (student_id = auth.uid() OR public.is_authorized_admin());

CREATE POLICY "Admin manage attempts" ON public.exercise_attempts
  FOR ALL USING (public.is_authorized_admin());

-- Secure Server-Side Grading RPC Function
CREATE OR REPLACE FUNCTION public.submit_and_grade_exercise(
  p_topic_id UUID,
  p_exercise_type TEXT,
  p_time_spent INTEGER,
  p_answers JSONB -- [{"question_id": "...", "answer": "..."}]
) RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_attempt_id UUID;
  v_total INTEGER := jsonb_array_length(p_answers);
  v_correct INTEGER := 0;
  v_item JSONB;
  v_q RECORD;
  v_is_correct BOOLEAN;
BEGIN
  INSERT INTO public.exercise_attempts (student_id, topic_id, exercise_type, score, total_questions, correct_answers, percentage, time_spent)
  VALUES (auth.uid(), p_topic_id, p_exercise_type, 0, v_total, 0, 0, p_time_spent)
  RETURNING id INTO v_attempt_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_answers) LOOP
    SELECT * INTO v_q FROM public.questions WHERE id = (v_item->>'question_id')::UUID;
    IF v_q.question_type = 'mcq' THEN
      v_is_correct := (v_item->>'answer') = v_q.correct_answer;
    ELSE
      -- Numerical comparison with tolerance
      v_is_correct := ABS((v_item->>'answer')::NUMERIC - v_q.correct_answer::NUMERIC) <= COALESCE(v_q.numerical_tolerance, 0.01);
    END IF;

    IF v_is_correct THEN v_correct := v_correct + 1; END IF;

    INSERT INTO public.attempt_answers (attempt_id, question_id, submitted_answer, is_correct, points_awarded)
    VALUES (v_attempt_id, v_q.id, v_item->>'answer', v_is_correct, CASE WHEN v_is_correct THEN 1 ELSE 0 END);
  END LOOP;

  UPDATE public.exercise_attempts
  SET score = v_correct,
      correct_answers = v_correct,
      percentage = CASE WHEN v_total > 0 THEN ROUND((v_correct::NUMERIC / v_total) * 100, 1) ELSE 0 END
  WHERE id = v_attempt_id;

  RETURN jsonb_build_object('attempt_id', v_attempt_id, 'score', v_correct, 'total', v_total);
END;
$$;
`;

// ============================================================================
// 3. INITIAL AUTHENTIC CURRICULUM TOPICS & QUESTION BANK (NO FAKE STUDENTS!)
// ============================================================================
const INITIAL_TOPICS = [
  // --- CAMBRIDGE IGCSE PHYSICS ---
  {
    id: 'top-igcse-1',
    curriculum_type: 'international',
    grade_or_level: 'Cambridge IGCSE Physics',
    title: '1. Motion, Forces and Energy (Хөдөлгөөн, Хүч ба Энерги)',
    description: 'Physical quantities, measurement techniques, speed, velocity, acceleration, mass, weight, density, and energy conservation.',
    order_index: 1,
    is_active: true,
    materials: [
      {
        id: 'mat-ig-1',
        title: 'IGCSE Kinematics & Dynamics Formula Sheet',
        material_type: 'formula_sheet',
        content_text: 'v = s / t  |  a = (v - u) / t  |  F = m × a  |  W = m × g (g = 9.8 N/kg)  |  ρ = m / V  |  Ek = ½mv²  |  Ep = mgh',
        file_url: ''
      }
    ]
  },
  {
    id: 'top-igcse-2',
    curriculum_type: 'international',
    grade_or_level: 'Cambridge IGCSE Physics',
    title: '2. Thermal Physics (Дулааны физик)',
    description: 'Kinetic particle model of matter, thermal expansion, specific heat capacity, melting, boiling, and heat transfer.',
    order_index: 2,
    is_active: true,
    materials: [
      {
        id: 'mat-ig-2',
        title: 'Thermal Energy Equations',
        material_type: 'formula_sheet',
        content_text: 'ΔE = m × c × Δθ  |  p₁V₁ = p₂V₂ (at constant T)  |  T(K) = θ(°C) + 273',
        file_url: ''
      }
    ]
  },
  {
    id: 'top-igcse-3',
    curriculum_type: 'international',
    grade_or_level: 'Cambridge IGCSE Physics',
    title: '3. Waves, Light and Sound (Долгион, Гэрэл ба Дуу)',
    description: 'General wave properties, reflection, refraction, refractive index, total internal reflection, electromagnetic spectrum, and sound waves.',
    order_index: 3,
    is_active: true,
    materials: [
      {
        id: 'mat-ig-3',
        title: 'Wave & Optics Key Laws',
        material_type: 'formula_sheet',
        content_text: 'v = f × λ  |  f = 1 / T  |  n = sin(i) / sin(r)  |  sin(c) = 1 / n',
        file_url: ''
      }
    ]
  },
  {
    id: 'top-igcse-4',
    curriculum_type: 'international',
    grade_or_level: 'Cambridge IGCSE Physics',
    title: '4. Electricity and Magnetism (Цахилгаан ба Соронзон)',
    description: 'Simple phenomena of magnetism, electrical quantities, Ohm’s law, series and parallel circuits, electrical power, and electromagnetic induction.',
    order_index: 4,
    is_active: true,
    materials: [
      {
        id: 'mat-ig-4',
        title: 'Circuits & Electrical Power Reference',
        material_type: 'formula_sheet',
        content_text: 'I = Q / t  |  V = I × R  |  P = I × V = I²R  |  E = I × V × t  |  R_total = R₁ + R₂ (series)',
        file_url: ''
      }
    ]
  },

  // --- CAMBRIDGE AS LEVEL PHYSICS ---
  {
    id: 'top-as-1',
    curriculum_type: 'international',
    grade_or_level: 'Cambridge AS Level Physics',
    title: '1. Physical Quantities, Units & Kinematics (Физик хэмжигдэхүүн ба Кинематик)',
    description: 'SI base units, homogeneity of physical equations, scalar & vector resolution, projectile motion, and SUVAT equations.',
    order_index: 1,
    is_active: true,
    materials: [
      {
        id: 'mat-as-1',
        title: 'AS Level SUVAT & Vectors Guide',
        material_type: 'formula_sheet',
        content_text: 'v = u + at  |  s = ut + ½at²  |  v² = u² + 2as  |  s = ½(u + v)t  |  Vx = V cosθ, Vy = V sinθ',
        file_url: ''
      }
    ]
  },
  {
    id: 'top-as-2',
    curriculum_type: 'international',
    grade_or_level: 'Cambridge AS Level Physics',
    title: '2. Dynamics, Momentum & Deformation of Solids (Динамик ба Импульс)',
    description: 'Newton’s laws of motion, conservation of linear momentum, elastic & inelastic collisions, Hooke’s law, and Young modulus.',
    order_index: 2,
    is_active: true,
    materials: [
      {
        id: 'mat-as-2',
        title: 'Momentum & Young Modulus Formulas',
        material_type: 'formula_sheet',
        content_text: 'p = m × v  |  F = Δp / Δt  |  F = k × x  |  Stress σ = F / A  |  Strain ε = x / L  |  Young Modulus E = σ / ε',
        file_url: ''
      }
    ]
  },
  {
    id: 'top-as-3',
    curriculum_type: 'international',
    grade_or_level: 'Cambridge AS Level Physics (9702)',
    title: '3. Superposition & Quantum Physics (Суперпозици ба Квантын физик)',
    description: 'Stationary waves, diffraction grating, interference, photoelectric effect, photon energy, and wave-particle duality.',
    order_index: 3,
    is_active: true,
    materials: [
      {
        id: 'mat-as-3',
        title: 'Quantum & Diffraction Formulas',
        material_type: 'formula_sheet',
        content_text: 'E = hf = hc / λ  |  hf = Φ + ½mv_max²  |  d sinθ = nλ  |  λ = ax / D',
        file_url: ''
      }
    ]
  },

  // --- CAMBRIDGE A LEVEL PHYSICS (9702) ---
  {
    id: 'top-al-1',
    curriculum_type: 'international',
    grade_or_level: 'Cambridge A Level Physics (9702)',
    title: '1. Motion in a circle & Gravitational fields (Тойргоор эргэх хөдөлгөөн ба Гравитацын орон)',
    description: 'Radians, angular speed, centripetal acceleration & force, Newton’s law of gravitation, gravitational field strength, and orbital motion.',
    order_index: 1,
    is_active: true,
    materials: [
      {
        id: 'mat-al-1',
        title: 'Circular Motion & Gravitation Formulas',
        material_type: 'formula_sheet',
        content_text: 'ω = θ/t = v/r  |  a = rω² = v²/r  |  F = mv²/r  |  F = GMm/r²  |  g = GM/r²  |  φ = -GM/r',
        file_url: ''
      }
    ]
  },
  {
    id: 'top-al-2',
    curriculum_type: 'international',
    grade_or_level: 'Cambridge A Level Physics (9702)',
    title: '2. Temperature, Ideal gases & Thermodynamics (Температур, Идеал хий ба Термодинамик)',
    description: 'Thermodynamic temperature scale, ideal gas equation, kinetic theory of gases, internal energy, and first law of thermodynamics.',
    order_index: 2,
    is_active: true,
    materials: [
      {
        id: 'mat-al-2',
        title: 'Ideal Gases & First Law Formulas',
        material_type: 'formula_sheet',
        content_text: 'pV = nRT = NkT  |  pV = ⅓Nm<c²>  |  Ek = (3/2)kT  |  ΔU = q + W',
        file_url: ''
      }
    ]
  },
  {
    id: 'top-al-3',
    curriculum_type: 'international',
    grade_or_level: 'Cambridge A Level Physics (9702)',
    title: '3. Oscillations (Хэлбэлзэл)',
    description: 'Simple harmonic motion (SHM), angular frequency, energy in SHM, damping, forced oscillations, and resonance.',
    order_index: 3,
    is_active: true,
    materials: [
      {
        id: 'mat-al-3',
        title: 'Simple Harmonic Motion (SHM) Equations',
        material_type: 'formula_sheet',
        content_text: 'a = -ω²x  |  x = x₀ sin(ωt)  |  v = ±ω√(x₀² - x²)  |  E = ½mω²x₀²',
        file_url: ''
      }
    ]
  },
  {
    id: 'top-al-4',
    curriculum_type: 'international',
    grade_or_level: 'Cambridge A Level Physics (9702)',
    title: '4. Electric fields, Capacitance & Magnetic fields (Цахилгаан орон, Багтаамж ба Соронзон орон)',
    description: 'Coulomb’s law, electric potential, capacitors in series/parallel, RC discharge, magnetic flux density, and electromagnetic induction.',
    order_index: 4,
    is_active: true,
    materials: [
      {
        id: 'mat-al-4',
        title: 'Fields & Capacitance Reference',
        material_type: 'formula_sheet',
        content_text: 'F = Q₁Q₂/(4πε₀r²)  |  C = Q/V  |  W = ½CV²  |  V = V₀e^(-t/RC)  |  F = BIl sinθ  |  E = -dΦ/dt',
        file_url: ''
      }
    ]
  },
  {
    id: 'top-al-5',
    curriculum_type: 'international',
    grade_or_level: 'Cambridge A Level Physics (9702)',
    title: '5. Alternating currents, Quantum & Nuclear physics (Хувьсах гүйдэл, Квант ба Цөмийн физик)',
    description: 'RMS values, rectification, photoelectric effect, de Broglie wavelength, mass defect, binding energy, and radioactive decay.',
    order_index: 5,
    is_active: true,
    materials: [
      {
        id: 'mat-al-5',
        title: 'AC, Quantum & Nuclear Formulas',
        material_type: 'formula_sheet',
        content_text: 'I_rms = I₀/√2  |  λ = h/p  |  ΔE = Δmc²  |  A = λN  |  N = N₀e^(-λt)',
        file_url: ''
      }
    ]
  },
  {
    id: 'top-al-6',
    curriculum_type: 'international',
    grade_or_level: 'Cambridge A Level Physics (9702)',
    title: '6. Medical imaging, Astronomy & Cosmology (Анагаахын дүрслэл, Одон орон ба Космологи)',
    description: 'X-ray attenuation, ultrasound acoustic impedance, Hubble’s law, Wien’s displacement law, Stefan-Boltzmann law, and redshift.',
    order_index: 6,
    is_active: true,
    materials: [
      {
        id: 'mat-al-6',
        title: 'Medical & Cosmology Equations',
        material_type: 'formula_sheet',
        content_text: 'I = I₀e^(-μx)  |  Z = ρc  |  L = 4πσr²T⁴  |  λ_max T = const  |  v = H₀d',
        file_url: ''
      }
    ]
  },

  // --- MONGOLIAN NATIONAL CURRICULUM (6–12-Р АНГИ) ---
  {
    id: 'top-nat-6-1',
    curriculum_type: 'national',
    grade_or_level: '6-р анги',
    title: '1. Физик хэмжигдэхүүн ба Хэмжилт',
    description: 'Урт, талбай, эзлэхүүн, хугацаа, температурыг хэмжих багажууд ба СИ системийн үндсэн нэгжүүд.',
    order_index: 1,
    is_active: true,
    materials: [
      {
        id: 'mat-n6-1',
        title: 'СИ системийн нэгжүүдийн хүснэгт',
        material_type: 'formula_sheet',
        content_text: 'Урт: метр (м) | Масс: килограмм (кг) | Хугацаа: секунд (с) | Талбай: S = a × b | Эзлэхүүн: V = a × b × c',
        file_url: ''
      }
    ]
  },
  {
    id: 'top-nat-7-1',
    curriculum_type: 'national',
    grade_or_level: '7-р анги',
    title: '1. Биеийн хөдөлгөөн ба Хурд',
    description: 'Механик хөдөлгөөн, зам ба шилжилт, жигд хөдөлгөөний хурд, дундаж хурд тооцоолох.',
    order_index: 1,
    is_active: true,
    materials: [
      {
        id: 'mat-n7-1',
        title: 'Хурд, зам, хугацааны томьёо',
        material_type: 'formula_sheet',
        content_text: 'v = s / t  |  s = v × t  |  t = s / v  |  1 м/с = 3.6 км/ц',
        file_url: ''
      }
    ]
  },
  {
    id: 'top-nat-8-1',
    curriculum_type: 'national',
    grade_or_level: '8-р анги',
    title: '1. Дулааны үзэгдэл ба Дотоод энерги',
    description: 'Температур, дулаан дамжуулал, хувийн дулаан багтаамж, бодисын агрегат төлөвийн шилжилт.',
    order_index: 1,
    is_active: true,
    materials: [
      {
        id: 'mat-n8-1',
        title: 'Дулааны тоо хэмжээний томьёонууд',
        material_type: 'formula_sheet',
        content_text: 'Q = c · m · (t₂ - t₁)  |  Хайлах дулаан: Q = λ · m  |  Уурших дулаан: Q = L · m',
        file_url: ''
      }
    ]
  },
  {
    id: 'top-nat-9-1',
    curriculum_type: 'national',
    grade_or_level: '9-р анги',
    title: '1. Цахилгаан гүйдэл ба Омын хууль',
    description: 'Цахилгаан цэнэг, гүйдлийн хүч, хүчдэл, эсэргүүцэл, Омын хууль, дамжуулагчийн цуваа ба зэрэгцээ холболт.',
    order_index: 1,
    is_active: true,
    materials: [
      {
        id: 'mat-n9-1',
        title: 'Цахилгаан хэлхээний үндсэн хуулиуд',
        material_type: 'formula_sheet',
        content_text: 'I = U / R  |  R = ρ · (l / S)  |  Цуваа: R = R₁ + R₂  |  Зэрэгцээ: 1/R = 1/R₁ + 1/R₂  |  P = U · I',
        file_url: ''
      }
    ]
  },
  {
    id: 'top-nat-10-1',
    curriculum_type: 'national',
    grade_or_level: '10-р анги',
    title: '1. Механик: Кинематик ба Ньютоны хуулиуд',
    description: 'Шулуун жигд хувьсах хөдөлгөөн, чөлөөт уналт, Ньютоны I, II, III хуулиуд, үрэлтийн ба уян харимхайн хүч.',
    order_index: 1,
    is_active: true,
    materials: [
      {
        id: 'mat-n10-1',
        title: 'Механикийн үндсэн томьёонууд (10-р анги)',
        material_type: 'formula_sheet',
        content_text: 'a = (v - v₀)/t  |  s = v₀t + at²/2  |  F = m·a  |  F_үр = μ·N  |  F_ух = -k·x',
        file_url: ''
      }
    ]
  },
  {
    id: 'top-nat-10-2',
    curriculum_type: 'national',
    grade_or_level: '10-р анги',
    title: '2. Хадгалагдах хуулиуд: Импульс ба Механик энерги',
    description: 'Биеийн импульс, импульс хадгалагдах хууль, кинетик ба потенциал энерги, механик ажил ба чадал.',
    order_index: 2,
    is_active: true,
    materials: [
      {
        id: 'mat-n10-2',
        title: 'Энерги ба Импульсийн томьёо',
        material_type: 'formula_sheet',
        content_text: 'p = m·v  |  Ek = mv²/2  |  Ep = mgh  |  A = F·s·cosα  |  N = A / t',
        file_url: ''
      }
    ]
  },
  {
    id: 'top-nat-11-1',
    curriculum_type: 'national',
    grade_or_level: '11-р анги',
    title: '1. Цахилгаан орон ба Тогтмол гүйдэл',
    description: 'Кулоны хууль, цахилгаан орны хүчлэг, потенциал, конденсаторын багтаамж, бүрэн хэлхээний Омын хууль.',
    order_index: 1,
    is_active: true,
    materials: [
      {
        id: 'mat-n11-1',
        title: 'Электростатик ба Бүрэн хэлхээ',
        material_type: 'formula_sheet',
        content_text: 'F = k·|q₁q₂|/r²  |  E = F / q  |  C = q / U  |  I = ε / (R + r)',
        file_url: ''
      }
    ]
  },
  {
    id: 'top-nat-12-1',
    curriculum_type: 'national',
    grade_or_level: '12-р анги',
    title: '1. Квант ба Атомын цөмийн физик',
    description: 'Фотоэффектийн үзэгдэл, Эйнштейний тэгшитгэл, Борын постулатууд, цацраг идэвхт задрал, цөмийн урвал.',
    order_index: 1,
    is_active: true,
    materials: [
      {
        id: 'mat-n12-1',
        title: 'Квант ба Цөмийн физикийн томьёо',
        material_type: 'formula_sheet',
        content_text: 'E = h·ν  |  h·ν = A_гар + mv²/2  |  N = N₀ · 2^(-t/T)  |  E = Δm · c²',
        file_url: ''
      }
    ]
  }
];

const INITIAL_QUESTIONS = [
  // --- IGCSE MOTION, FORCES & ENERGY ---
  {
    id: 'q-ig-1',
    topic_id: 'top-igcse-1',
    question_type: 'mcq',
    question_text: 'Which of the following quantities is a vector quantity?',
    formula_hint: '',
    options: ['Speed (Хурдны хэмжээ)', 'Mass (Масс)', 'Acceleration (Хурдатгал)', 'Temperature (Температур)'],
    correct_answer: '2',
    explanation: 'Acceleration has both magnitude and direction, making it a vector quantity. Speed, mass, and temperature are scalar quantities.',
    numerical_tolerance: 0,
    unit: '',
    difficulty: 'Амархан',
    is_active: true
  },
  {
    id: 'q-ig-2',
    topic_id: 'top-igcse-1',
    question_type: 'mcq',
    question_text: 'A car accelerates uniformly from rest to 20 m/s in 5.0 s. What is its acceleration?',
    formula_hint: 'a = (v - u) / t',
    options: ['2.0 m/s²', '4.0 m/s²', '25 m/s²', '100 m/s²'],
    correct_answer: '1',
    explanation: 'Using a = (v - u) / t = (20 - 0) / 5.0 = 4.0 m/s².',
    numerical_tolerance: 0,
    unit: '',
    difficulty: 'Амархан',
    is_active: true
  },
  {
    id: 'q-ig-3',
    topic_id: 'top-igcse-1',
    question_type: 'mcq',
    question_text: 'What does the gradient of a speed-time graph represent?',
    formula_hint: '',
    options: ['Distance travelled', 'Acceleration', 'Average speed', 'Resultant force'],
    correct_answer: '1',
    explanation: 'The gradient (slope) of a speed-time graph equals Δv / Δt, which is acceleration. The area under the graph gives distance.',
    numerical_tolerance: 0,
    unit: '',
    difficulty: 'Дунд',
    is_active: true
  },
  {
    id: 'q-ig-p1',
    topic_id: 'top-igcse-1',
    question_type: 'problem',
    question_text: 'A block of mass 3.5 kg is lifted vertically by 4.0 m. Calculate the gravitational potential energy gained by the block. (Take g = 9.8 N/kg)',
    formula_hint: 'ΔEp = m × g × Δh',
    options: [],
    correct_answer: '137.2',
    explanation: 'ΔEp = m × g × Δh = 3.5 kg × 9.8 N/kg × 4.0 m = 137.2 J.',
    numerical_tolerance: 0.5,
    unit: 'J',
    difficulty: 'Дунд',
    is_active: true
  },
  {
    id: 'q-ig-p2',
    topic_id: 'top-igcse-1',
    question_type: 'problem',
    question_text: 'A metal cube has a mass of 540 g and a volume of 200 cm³. Calculate its density in g/cm³.',
    formula_hint: 'ρ = m / V',
    options: [],
    correct_answer: '2.7',
    explanation: 'ρ = m / V = 540 g / 200 cm³ = 2.7 g/cm³ (which corresponds to aluminium).',
    numerical_tolerance: 0.05,
    unit: 'g/cm³',
    difficulty: 'Амархан',
    is_active: true
  },

  // --- IGCSE THERMAL PHYSICS ---
  {
    id: 'q-ig-th1',
    topic_id: 'top-igcse-2',
    question_type: 'mcq',
    question_text: 'Which method of thermal energy transfer does NOT require a medium (can occur in a vacuum)?',
    formula_hint: '',
    options: ['Conduction (Дулаан дамжуулал)', 'Convection (Конвекц)', 'Infrared Radiation (Цацраг)', 'Evaporation (Ууршилт)'],
    correct_answer: '2',
    explanation: 'Infrared radiation transfers thermal energy via electromagnetic waves and does not require particles, allowing heat from the Sun to reach Earth.',
    numerical_tolerance: 0,
    unit: '',
    difficulty: 'Амархан',
    is_active: true
  },
  {
    id: 'q-ig-th-p1',
    topic_id: 'top-igcse-2',
    question_type: 'problem',
    question_text: 'How much thermal energy is needed to raise the temperature of 2.0 kg of water from 20°C to 45°C? (Specific heat capacity of water c = 4200 J/(kg·°C))',
    formula_hint: 'ΔE = m × c × Δθ',
    options: [],
    correct_answer: '210000',
    explanation: 'Δθ = 45 - 20 = 25°C. ΔE = 2.0 × 4200 × 25 = 210,000 J (or 210 kJ).',
    numerical_tolerance: 100,
    unit: 'J',
    difficulty: 'Дунд',
    is_active: true
  },

  // --- AS LEVEL PHYSICS ---
  {
    id: 'q-as-1',
    topic_id: 'top-as-1',
    question_type: 'mcq',
    question_text: 'Which of the following is NOT an SI base unit?',
    formula_hint: '',
    options: ['Kelvin (K)', 'Ampere (A)', 'Newton (N)', 'Mole (mol)'],
    correct_answer: '2',
    explanation: 'Newton (N) is a derived unit equal to kg·m·s⁻². Kelvin, Ampere, and Mole are among the 7 SI base units.',
    numerical_tolerance: 0,
    unit: '',
    difficulty: 'Амархан',
    is_active: true
  },
  {
    id: 'q-as-2',
    topic_id: 'top-as-1',
    question_type: 'mcq',
    question_text: 'A projectile is launched horizontally from a cliff with speed 15 m/s. Ignoring air resistance, what is its horizontal velocity after 2.0 s?',
    formula_hint: 'ax = 0',
    options: ['0 m/s', '15 m/s', '19.6 m/s', '30 m/s'],
    correct_answer: '1',
    explanation: 'Without air resistance, there is no horizontal force acting on the projectile, so horizontal velocity remains constant at 15 m/s.',
    numerical_tolerance: 0,
    unit: '',
    difficulty: 'Дунд',
    is_active: true
  },
  {
    id: 'q-as-p1',
    topic_id: 'top-as-1',
    question_type: 'problem',
    question_text: 'A stone is dropped from rest from a bridge and hits the water 2.5 s later. Calculate the height of the bridge above the water. (g = 9.81 m/s²)',
    formula_hint: 's = ut + ½gt²',
    options: [],
    correct_answer: '30.66',
    explanation: 'Since u = 0, s = 0.5 × 9.81 × (2.5)² = 0.5 × 9.81 × 6.25 = 30.66 m.',
    numerical_tolerance: 0.2,
    unit: 'm',
    difficulty: 'Дунд',
    is_active: true
  },

  // --- A LEVEL PHYSICS (9702) ---
  {
    id: 'q-al-1',
    topic_id: 'top-al-1',
    question_type: 'mcq',
    question_text: 'A satellite orbits Earth at a constant speed in a circular path. Which statement about its acceleration is correct?',
    formula_hint: 'a = v²/r',
    options: [
      'Its acceleration is zero because speed is constant',
      'Its acceleration is directed tangentially to the orbit',
      'Its acceleration is directed towards the centre of the Earth',
      'Its acceleration is directed away from the centre of the Earth'
    ],
    correct_answer: '2',
    explanation: 'In uniform circular motion, velocity direction continuously changes, creating a centripetal acceleration directed towards the centre of the circle.',
    numerical_tolerance: 0,
    unit: '',
    difficulty: 'Амархан',
    is_active: true
  },
  {
    id: 'q-al-p1',
    topic_id: 'top-al-1',
    question_type: 'problem',
    question_text: 'A 0.50 kg mass is whirled in a horizontal circle of radius 1.2 m at a constant speed of 6.0 m/s. Calculate the centripetal force acting on the mass.',
    formula_hint: 'F = m v² / r',
    options: [],
    correct_answer: '15',
    explanation: 'F = (0.50 × 6.0²) / 1.2 = (0.50 × 36) / 1.2 = 15 N.',
    numerical_tolerance: 0.1,
    unit: 'N',
    difficulty: 'Дунд',
    is_active: true
  },
  {
    id: 'q-al-2',
    topic_id: 'top-al-3',
    question_type: 'mcq',
    question_text: 'Which condition defines simple harmonic motion (SHM)?',
    formula_hint: 'a = -ω²x',
    options: [
      'Acceleration is constant and opposite to velocity',
      'Acceleration is directly proportional to displacement and directed towards the equilibrium position',
      'Velocity is directly proportional to displacement',
      'Kinetic energy remains constant throughout the motion'
    ],
    correct_answer: '1',
    explanation: 'SHM is defined by a = -ω²x: acceleration is proportional to displacement from equilibrium and always directed towards equilibrium.',
    numerical_tolerance: 0,
    unit: '',
    difficulty: 'Амархан',
    is_active: true
  },

  // --- NATIONAL CURRICULUM: 6-Р АНГИ ---
  {
    id: 'q-n6-1',
    topic_id: 'top-nat-6-1',
    question_type: 'mcq',
    question_text: 'Олон улсын СИ системд уртын үндсэн нэгж аль нь вэ?',
    formula_hint: '',
    options: ['Сантиметр (см)', 'Километр (км)', 'Метр (м)', 'Миллиметр (мм)'],
    correct_answer: '2',
    explanation: 'Олон улсын нэгжийн СИ системд уртын үндсэн нэгж нь метр (м) юм.',
    numerical_tolerance: 0,
    unit: '',
    difficulty: 'Амархан',
    is_active: true
  },
  {
    id: 'q-n6-2',
    topic_id: 'top-nat-6-1',
    question_type: 'mcq',
    question_text: 'Шингэний эзлэхүүнийг ямар багажаар хэмждэг вэ?',
    formula_hint: '',
    options: ['Термометр', 'Мензурк (Хэмжээст цилиндр)', 'Динамометр', 'Секундомер'],
    correct_answer: '1',
    explanation: 'Шингэний эзлэхүүнийг хуваарь бүхий хэмжээст цилиндр буюу мензуркээр хэмждэг.',
    numerical_tolerance: 0,
    unit: '',
    difficulty: 'Амархан',
    is_active: true
  },
  {
    id: 'q-n6-p1',
    topic_id: 'top-nat-6-1',
    question_type: 'problem',
    question_text: 'Тэгш өнцөгт параллелепипед хэлбэртэй хайрцгийн урт 5 см, өргөн 4 см, өндөр 3 см бол түүний эзлэхүүнийг см³ нэгжээр олно уу.',
    formula_hint: 'V = a × b × c',
    options: [],
    correct_answer: '60',
    explanation: 'V = 5 см × 4 см × 3 см = 60 см³.',
    numerical_tolerance: 0.1,
    unit: 'см³',
    difficulty: 'Амархан',
    is_active: true
  },

  // --- NATIONAL CURRICULUM: 7-Р АНГИ ---
  {
    id: 'q-n7-1',
    topic_id: 'top-nat-7-1',
    question_type: 'mcq',
    question_text: '72 км/ц хурдыг м/с нэгж рүү шилжүүлбэл хэд болох вэ?',
    formula_hint: '1 м/с = 3.6 км/ц',
    options: ['10 м/с', '20 м/с', '36 м/с', '25 м/с'],
    correct_answer: '1',
    explanation: '72 км/ц = 72000 м / 3600 с = 20 м/с болно.',
    numerical_tolerance: 0,
    unit: '',
    difficulty: 'Амархан',
    is_active: true
  },
  {
    id: 'q-n7-p1',
    topic_id: 'top-nat-7-1',
    question_type: 'problem',
    question_text: 'Автомашин 15 м/с тогтмол хурдтайгаар 40 секундийн турш явсан бол ямар зам туулсан бэ?',
    formula_hint: 's = v × t',
    options: [],
    correct_answer: '600',
    explanation: 's = v × t = 15 м/с × 40 с = 600 м.',
    numerical_tolerance: 0.5,
    unit: 'м',
    difficulty: 'Амархан',
    is_active: true
  },

  // --- NATIONAL CURRICULUM: 8-Р АНГИ ---
  {
    id: 'q-n8-1',
    topic_id: 'top-nat-8-1',
    question_type: 'mcq',
    question_text: 'Хатуу биеийн дотор дулаан дамжих үндсэн хэлбэр аль нь вэ?',
    formula_hint: '',
    options: ['Конвекц', 'Дулаан дамжуулал', 'Цацраг', 'Ууршилт'],
    correct_answer: '1',
    explanation: 'Хатуу биеийн бөөмс байрнаасаа шилжихгүйгээр хэлбэлзэх хөдөлгөөнөөрөө энерги дамжуулахыг дулаан дамжуулал гэнэ.',
    numerical_tolerance: 0,
    unit: '',
    difficulty: 'Амархан',
    is_active: true
  },
  {
    id: 'q-n8-p1',
    topic_id: 'top-nat-8-1',
    question_type: 'problem',
    question_text: '2 кг масстай хөнгөн цагааныг 10°C-аас 30°C хүртэл халаахад хэдэн Жоуль дулаан шаардагдах вэ? (Хөнгөн цагааны хувийн дулаан багтаамж c = 900 Ж/(кг·°C))',
    formula_hint: 'Q = c · m · Δt',
    options: [],
    correct_answer: '36000',
    explanation: 'Δt = 30 - 10 = 20°C. Q = 900 × 2 × 20 = 36,000 Ж.',
    numerical_tolerance: 10,
    unit: 'Ж',
    difficulty: 'Дунд',
    is_active: true
  },

  // --- NATIONAL CURRICULUM: 9-Р АНГИ ---
  {
    id: 'q-n9-1',
    topic_id: 'top-nat-9-1',
    question_type: 'mcq',
    question_text: 'Хэлхээний хэсгийн Омын хуулийн томьёо аль нь вэ?',
    formula_hint: '',
    options: ['I = U · R', 'I = U / R', 'I = R / U', 'U = I / R'],
    correct_answer: '1',
    explanation: 'Хэлхээний хэсгээр гүйх гүйдлийн хүч нь хүчдэлтэй шууд, эсэргүүцэлтэй урвуу хамааралтай: I = U / R.',
    numerical_tolerance: 0,
    unit: '',
    difficulty: 'Амархан',
    is_active: true
  },
  {
    id: 'q-n9-p1',
    topic_id: 'top-nat-9-1',
    question_type: 'problem',
    question_text: '12 Ом эсэргүүцэлтэй чийдэнг 36 В хүчдэлд залгахад түүгээр гүйх гүйдлийн хүчийг Ампер (А) нэгжээр олно уу.',
    formula_hint: 'I = U / R',
    options: [],
    correct_answer: '3',
    explanation: 'I = U / R = 36 В / 12 Ом = 3 А.',
    numerical_tolerance: 0.05,
    unit: 'А',
    difficulty: 'Амархан',
    is_active: true
  },

  // --- NATIONAL CURRICULUM: 10-Р АНГИ ---
  {
    id: 'q-n10-1',
    topic_id: 'top-nat-10-1',
    question_type: 'mcq',
    question_text: 'Ньютоны II хуулиар биеийн олж авах хурдатгал юунаас хэрхэн хамаарах вэ?',
    formula_hint: 'F = m · a',
    options: [
      'Хүчтэй урвуу, масстай шууд хамаарна',
      'Хүчтэй шууд, масстай урвуу хамаарна',
      'Хүч болон масстай хоёулантай нь шууд хамаарна',
      'Биеийн массаас хамаарахгүй'
    ],
    correct_answer: '1',
    explanation: 'Ньютоны 2-р хуулиар a = F / m буюу биед үйлчлэх хүчтэй шууд, биеийн масстай урвуу хамааралтай.',
    numerical_tolerance: 0,
    unit: '',
    difficulty: 'Амархан',
    is_active: true
  },
  {
    id: 'q-n10-2',
    topic_id: 'top-nat-10-1',
    question_type: 'mcq',
    question_text: 'Тайван байдлаас эхлэн 3 м/с² тогтмол хурдатгалтай хөдөлсөн бие 4 секундийн дараа ямар хурдтай болох вэ?',
    formula_hint: 'v = v₀ + a·t',
    options: ['7 м/с', '12 м/с', '24 м/с', '1.33 м/с'],
    correct_answer: '1',
    explanation: 'v₀ = 0 тул v = 0 + 3 м/с² × 4 с = 12 м/с болно.',
    numerical_tolerance: 0,
    unit: '',
    difficulty: 'Амархан',
    is_active: true
  },
  {
    id: 'q-n10-3',
    topic_id: 'top-nat-10-1',
    question_type: 'mcq',
    question_text: 'Уян харимхай пүршийг 0.05 м сунгахад 20 Н харимхайн хүч үүсэв. Пүршний хат (k) хэд вэ?',
    formula_hint: 'F = k · x',
    options: ['1 Н/м', '100 Н/м', '400 Н/м', '250 Н/м'],
    correct_answer: '2',
    explanation: 'k = F / x = 20 Н / 0.05 м = 400 Н/м.',
    numerical_tolerance: 0,
    unit: '',
    difficulty: 'Дунд',
    is_active: true
  },
  {
    id: 'q-n10-p1',
    topic_id: 'top-nat-10-1',
    question_type: 'problem',
    question_text: 'Хэвтээ гадаргуу дээрх 5 кг масстай ачааг 25 Н хэвтээ хүчээр татав. Үрэлтийн коэффициент μ = 0.2 бол биеийн хурдатгалыг олно уу. (g = 10 м/с²)',
    formula_hint: 'a = (F - μmg) / m',
    options: [],
    correct_answer: '3',
    explanation: 'Үрэлтийн хүч F_үр = μ·m·g = 0.2 × 5 × 10 = 10 Н. Нийлбэр хүч F_нийт = 25 - 10 = 15 Н. Хурдатгал a = 15 Н / 5 кг = 3 м/с².',
    numerical_tolerance: 0.1,
    unit: 'м/с²',
    difficulty: 'Дунд',
    is_active: true
  },
  {
    id: 'q-n10-p2',
    topic_id: 'top-nat-10-1',
    question_type: 'problem',
    question_text: 'Тайван байдлаас хөдөлсөн бие 6 секундийн дотор 54 м зам туулсан бол түүний хурдатгалыг олно уу.',
    formula_hint: 's = a·t² / 2',
    options: [],
    correct_answer: '3',
    explanation: 's = a·t² / 2 томьёоноос a = 2s / t² = (2 × 54) / 36 = 108 / 36 = 3 м/с².',
    numerical_tolerance: 0.05,
    unit: 'м/с²',
    difficulty: 'Дунд',
    is_active: true
  },
  {
    id: 'q-n10-2-1',
    topic_id: 'top-nat-10-2',
    question_type: 'mcq',
    question_text: 'Битүү системд харилцан үйлчлэлцэж буй биеүдийн импульсийн нийлбэр ямар байх вэ?',
    formula_hint: 'p₁ + p₂ = const',
    options: ['Үргэлж өснө', 'Тогтмол хадгалагдана', 'Тэг болно', 'Хугацаанаас хамаарч буурна'],
    correct_answer: '1',
    explanation: 'Импульс хадгалагдах хууль ёсоор гаднын хүчний үйлчлэлгүй битүү системд биеүдийн импульсийн вектор нийлбэр тогтмол хадгалагдана.',
    numerical_tolerance: 0,
    unit: '',
    difficulty: 'Амархан',
    is_active: true
  },
  {
    id: 'q-n10-2-p1',
    topic_id: 'top-nat-10-2',
    question_type: 'problem',
    question_text: '4 кг масстай бие 6 м/с хурдтай хөдөлж байгаа бол түүний кинетик энергийг Жоуль (Ж) нэгжээр олно уу.',
    formula_hint: 'Ek = m·v² / 2',
    options: [],
    correct_answer: '72',
    explanation: 'Ek = (4 кг × 6²) / 2 = (4 × 36) / 2 = 72 Ж.',
    numerical_tolerance: 0.1,
    unit: 'Ж',
    difficulty: 'Амархан',
    is_active: true
  },

  // --- NATIONAL CURRICULUM: 11-Р АНГИ ---
  {
    id: 'q-n11-1',
    topic_id: 'top-nat-11-1',
    question_type: 'mcq',
    question_text: 'Хоёр цэгэн цэнэгийн хоорондох зайг 2 дахин ихэсгэхэд Кулоны харилцан үйлчлэлийн хүч хэрхэн өөрчлөгдөх вэ?',
    formula_hint: 'F = k·|q₁q₂| / r²',
    options: ['2 дахин ихэснэ', '2 дахин багасна', '4 дахин багасна', '4 дахин ихэснэ'],
    correct_answer: '2',
    explanation: 'Кулоны хүч нь цэнэгүүдийн хоорондох зайн квадраттай урвуу хамааралтай тул зай 2 дахин өсөхөд хүч 2² = 4 дахин багасна.',
    numerical_tolerance: 0,
    unit: '',
    difficulty: 'Дунд',
    is_active: true
  },
  {
    id: 'q-n11-p1',
    topic_id: 'top-nat-11-1',
    question_type: 'problem',
    question_text: 'Цахилгаан хөдөлгөгч хүч нь ε = 12 В, дотоод эсэргүүцэл нь r = 1 Ом үүсгүүрт R = 5 Ом гадаад эсэргүүцэл залгав. Хэлхээний гүйдлийн хүчийг олно уу.',
    formula_hint: 'I = ε / (R + r)',
    options: [],
    correct_answer: '2',
    explanation: 'Бүрэн хэлхээний Омын хуулиар I = 12 В / (5 Ом + 1 Ом) = 12 / 6 = 2 А.',
    numerical_tolerance: 0.05,
    unit: 'А',
    difficulty: 'Дунд',
    is_active: true
  },

  // --- NATIONAL CURRICULUM: 12-Р АНГИ ---
  {
    id: 'q-n12-1',
    topic_id: 'top-nat-12-1',
    question_type: 'mcq',
    question_text: 'Фотоэффектийн үзэгдэлд фотоэлектроны максимал кинетик энерги юунаас шууд хамаарах вэ?',
    formula_hint: 'hν = A_гар + Ek_max',
    options: ['Гэрлийн эрчмээс', 'Гэрлийн давтамжаас', 'Металлын талбайгаас', 'Гэрэлтүүлэх хугацаанаас'],
    correct_answer: '1',
    explanation: 'Эйнштейний тэгшитгэл ёсоор фотоэлектроны кинетик энерги нь тусаж буй гэрлийн давтамжаас (ν) шууд хамаарах ба гэрлийн эрчмээс хамаарахгүй.',
    numerical_tolerance: 0,
    unit: '',
    difficulty: 'Дунд',
    is_active: true
  },
  {
    id: 'q-n12-p1',
    topic_id: 'top-nat-12-1',
    question_type: 'problem',
    question_text: 'Цацраг идэвхт изотопын хагас задралын үе T = 4 хоног. Анх 80 г изотоп байсан бол 12 хоногийн дараа хэдэн грамм задралгүй үлдэх вэ?',
    formula_hint: 'm = m₀ · 2^(-t/T)',
    options: [],
    correct_answer: '10',
    explanation: 'Хагас задралын тоо n = t / T = 12 / 4 = 3. Үлдэх масс m = 80 / 2³ = 80 / 8 = 10 г.',
    numerical_tolerance: 0.1,
    unit: 'г',
    difficulty: 'Дунд',
    is_active: true
  }
];

// ============================================================================
// 4. STORAGE REPOSITORY HOOK (SUPABASE-COMPATIBLE PERSISTENT ENGINE)
// ============================================================================
const STORAGE_KEYS = {
  USERS: 'physics_platform_users_v1',
  TOPICS: 'physics_platform_topics_v1',
  QUESTIONS: 'physics_platform_questions_v1',
  ATTEMPTS: 'physics_platform_attempts_v1',
  SESSION: 'physics_platform_session_v1'
};

// Simple deterministic hash for demo password storage
const simpleHash = (str) => {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return `h_${Math.abs(hash).toString(16)}`;
};

// ============================================================================
// 5. MAIN APPLICATION COMPONENT
// ============================================================================
export default function App() {
  // --- Persistent State Initialization (Zero Fake Student Data!) ---
  const [users, setUsers] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.USERS);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [topics, setTopics] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.TOPICS);
      return saved ? JSON.parse(saved) : INITIAL_TOPICS;
    } catch {
      return INITIAL_TOPICS;
    }
  });

  const [questions, setQuestions] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.QUESTIONS);
      return saved ? JSON.parse(saved) : INITIAL_QUESTIONS;
    } catch {
      return INITIAL_QUESTIONS;
    }
  });

  const [attempts, setAttempts] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.ATTEMPTS);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [currentUserId, setCurrentUserId] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.SESSION) || null;
    } catch {
      return null;
    }
  });

  // --- Navigation & UI State ---
  // Routes: 'landing' | 'auth' | 'curriculum_select' | 'topics' | 'exercise' | 'results' | 'dashboard' | 'profile' | 'admin'
  const [route, setRoute] = useState('landing');
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'register' | 'reset' | 'admin_init'
  const [selectedCurriculumType, setSelectedCurriculumType] = useState(null); // 'international' | 'national'
  const [selectedGradeOrLevel, setSelectedGradeOrLevel] = useState(null);
  const [selectedTopicId, setSelectedTopicId] = useState(null);
  const [activeExerciseType, setActiveExerciseType] = useState('mcq'); // 'mcq' | 'problem'
  const [latestAttemptId, setLatestAttemptId] = useState(null);

  const [toast, setToast] = useState(null);
  const [confirmModal, setConfirmModal] = useState(null);

  // Sync to localStorage
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(users));
  }, [users]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.TOPICS, JSON.stringify(topics));
  }, [topics]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.QUESTIONS, JSON.stringify(questions));
  }, [questions]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.ATTEMPTS, JSON.stringify(attempts));
  }, [attempts]);

  useEffect(() => {
    if (currentUserId) {
      localStorage.setItem(STORAGE_KEYS.SESSION, currentUserId);
    } else {
      localStorage.removeItem(STORAGE_KEYS.SESSION);
    }
  }, [currentUserId]);

  const currentUser = useMemo(
    () => users.find((u) => u.id === currentUserId) || null,
    [users, currentUserId]
  );

  // Strict Admin Verification (Requires both role === 'admin' AND allowlisted email)
  const isAdmin = useMemo(
    () =>
      Boolean(
        currentUser &&
          currentUser.role === 'admin' &&
          currentUser.email.toLowerCase() === AUTHORIZED_ADMIN_EMAIL &&
          currentUser.is_active
      ),
    [currentUser]
  );

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  // Check if a student has access to a specific curriculum and grade/level
  const canAccessCurriculumLevel = (currType, gradeLevel) => {
    if (!currentUser) return false;
    if (isAdmin) return true;
    if (currentUser.allow_all_curricula) return true;
    return (
      currentUser.curriculum_type === currType &&
      currentUser.grade_or_level === gradeLevel
    );
  };

  // Navigation Handlers with Access Enforcement
  const handleSelectCurriculumCard = (currType) => {
    if (!currentUser) {
      setSelectedCurriculumType(currType);
      setAuthMode('login');
      setRoute('auth');
      showToast('Хичээл болон дасгал руу нэвтрэхийн тулд эхлээд нэвтэрнэ үү.', 'info');
      return;
    }

    if (!isAdmin && !currentUser.allow_all_curricula && currentUser.curriculum_type !== currType) {
      showToast(
        `Та зөвхөн өөрийн бүртгүүлсэн (${
          currentUser.curriculum_type === 'international' ? 'Олон улсын' : 'Үндэсний'
        }) хөтөлбөрт хандах эрхтэй.`,
        'error'
      );
      return;
    }

    setSelectedCurriculumType(currType);
    setRoute('curriculum_select');
  };

  const handleSelectGradeOrLevel = (gradeLevel) => {
    if (!canAccessCurriculumLevel(selectedCurriculumType, gradeLevel)) {
      showToast(
        `Та зөвхөн өөрийн бүртгүүлсэн "${currentUser?.grade_or_level}" түвшний хичээлд нэвтрэх эрхтэй.`,
        'error'
      );
      return;
    }
    setSelectedGradeOrLevel(gradeLevel);
    setRoute('topics');
  };

  const handleStartExercise = (topicId, exType) => {
    setSelectedTopicId(topicId);
    setActiveExerciseType(exType);
    setRoute('exercise');
  };

  const handleLogout = () => {
    setCurrentUserId(null);
    setRoute('landing');
    showToast('Системээс амжилттай гарлаа.', 'info');
  };

  return (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col font-sans antialiased selection:bg-blue-100 selection:text-[#0F294A]">
      {/* ====================================================================
          HEADER NAVIGATION
         ==================================================================== */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          {/* Logo */}
          <button
            onClick={() => setRoute('landing')}
            className="flex items-center gap-3 text-left group focus:outline-none"
          >
            <div className="w-10 h-10 rounded-xl bg-[#0F294A] text-white flex items-center justify-center shadow-sm group-hover:bg-[#1E3A8A] transition-colors">
              <Atom className="w-6 h-6" />
            </div>
            <div>
              <span className="block text-base sm:text-lg font-extrabold tracking-tight text-[#0F294A] leading-none">
                PHYSICS LEARNING
              </span>
              <span className="block text-[11px] font-medium text-slate-500 mt-0.5">
                Learn. Practice. Improve.
              </span>
            </div>
          </button>

          {/* Navigation Links */}
          <nav className="flex items-center gap-1 sm:gap-2">
            <button
              onClick={() => setRoute('landing')}
              className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                route === 'landing' || route === 'curriculum_select' || route === 'topics'
                  ? 'bg-[#EFF6FF] text-[#1E3A8A] font-semibold'
                  : 'text-slate-600 hover:text-[#0F294A] hover:bg-slate-50'
              }`}
            >
              Нүүр
            </button>

            {currentUser && !isAdmin && (
              <>
                <button
                  onClick={() => setRoute('dashboard')}
                  className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                    route === 'dashboard'
                      ? 'bg-[#EFF6FF] text-[#1E3A8A] font-semibold'
                      : 'text-slate-600 hover:text-[#0F294A] hover:bg-slate-50'
                  }`}
                >
                  Миний ахиц
                </button>
                <button
                  onClick={() => setRoute('profile')}
                  className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors hidden sm:inline-flex ${
                    route === 'profile'
                      ? 'bg-[#EFF6FF] text-[#1E3A8A] font-semibold'
                      : 'text-slate-600 hover:text-[#0F294A] hover:bg-slate-50'
                  }`}
                >
                  Миний профайл
                </button>
              </>
            )}

            {isAdmin && (
              <button
                onClick={() => setRoute('admin')}
                className={`px-3 py-2 rounded-lg text-sm font-semibold flex items-center gap-1.5 transition-colors ${
                  route === 'admin'
                    ? 'bg-[#0F294A] text-white'
                    : 'bg-[#EFF6FF] text-[#1E3A8A] hover:bg-blue-100'
                }`}
              >
                <Shield className="w-4 h-4" />
                <span>Админ самбар</span>
              </button>
            )}

            {currentUser ? (
              <div className="flex items-center gap-2 pl-2 border-l border-slate-200 ml-1">
                <button
                  onClick={() => setRoute(isAdmin ? 'admin' : 'profile')}
                  className="hidden md:flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#F8FAFC] border border-slate-200 text-xs font-semibold text-slate-700 hover:border-blue-300"
                >
                  <User className="w-3.5 h-3.5 text-[#1E3A8A]" />
                  <span className="max-w-[120px] truncate">{currentUser.full_name}</span>
                </button>
                <button
                  onClick={handleLogout}
                  className="px-3 py-2 rounded-lg text-sm font-medium text-rose-600 hover:bg-rose-50 flex items-center gap-1.5 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                  <span className="hidden sm:inline">Гарах</span>
                </button>
              </div>
            ) : (
              <button
                onClick={() => {
                  setAuthMode('login');
                  setRoute('auth');
                }}
                className="ml-2 px-4 py-2 rounded-xl bg-[#0F294A] hover:bg-[#1E3A8A] text-white text-sm font-semibold flex items-center gap-2 shadow-sm transition-colors"
              >
                <LogIn className="w-4 h-4" />
                <span>Нэвтрэх</span>
              </button>
            )}
          </nav>
        </div>
      </header>

      {/* ====================================================================
          BREADCRUMBS (FOR INNER PAGES)
         ==================================================================== */}
      {route !== 'landing' && route !== 'auth' && (
        <div className="bg-[#F8FAFC] border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex items-center flex-wrap gap-2 text-xs font-medium text-slate-500">
            <button
              onClick={() => setRoute('landing')}
              className="hover:text-[#1E3A8A] transition-colors"
            >
              Нүүр
            </button>

            {(route === 'curriculum_select' ||
              route === 'topics' ||
              route === 'exercise' ||
              route === 'results') &&
              selectedCurriculumType && (
                <>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  <button
                    onClick={() => setRoute('curriculum_select')}
                    className="hover:text-[#1E3A8A] transition-colors"
                  >
                    {selectedCurriculumType === 'international'
                      ? 'Олон улсын хөтөлбөр'
                      : 'Үндэсний хөтөлбөр'}
                  </button>
                </>
              )}

            {(route === 'topics' || route === 'exercise' || route === 'results') &&
              selectedGradeOrLevel && (
                <>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  <button
                    onClick={() => setRoute('topics')}
                    className="hover:text-[#1E3A8A] transition-colors"
                  >
                    {selectedGradeOrLevel}
                  </button>
                </>
              )}

            {(route === 'exercise' || route === 'results') && selectedTopicId && (
              <>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                <span className="text-[#0F294A] font-semibold truncate max-w-[240px]">
                  {topics.find((t) => t.id === selectedTopicId)?.title}
                </span>
              </>
            )}

            {route === 'dashboard' && (
              <>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                <span className="text-[#0F294A] font-semibold">Миний суралцах самбар</span>
              </>
            )}

            {route === 'profile' && (
              <>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                <span className="text-[#0F294A] font-semibold">Миний профайл</span>
              </>
            )}

            {route === 'admin' && (
              <>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                <span className="text-[#0F294A] font-semibold">Администраторын удирдлагын самбар</span>
              </>
            )}
          </div>
        </div>
      )}

      {/* ====================================================================
          TOAST NOTIFICATION
         ==================================================================== */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-md">
          <div
            className={`flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg border text-sm font-medium ${
              toast.type === 'error'
                ? 'bg-red-50 border-red-200 text-red-800'
                : toast.type === 'info'
                ? 'bg-[#EFF6FF] border-blue-200 text-[#0F294A]'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
          >
            {toast.type === 'error' ? (
              <XCircle className="w-5 h-5 text-[#EF4444] shrink-0" />
            ) : toast.type === 'info' ? (
              <Info className="w-5 h-5 text-[#1E3A8A] shrink-0" />
            ) : (
              <CheckCircle2 className="w-5 h-5 text-[#10B981] shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
        </div>
      )}

      {/* ====================================================================
          CONFIRMATION MODAL
         ==================================================================== */}
      {confirmModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="w-10 h-10 rounded-full bg-rose-50 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-slate-900">{confirmModal.title}</h3>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">{confirmModal.message}</p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => setConfirmModal(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Цуцлах
              </button>
              <button
                onClick={() => {
                  confirmModal.onConfirm();
                  setConfirmModal(null);
                }}
                className="px-4 py-2 rounded-xl bg-[#EF4444] hover:bg-red-600 text-white text-sm font-semibold"
              >
                Тийм, устгах
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          MAIN PAGE ROUTER
         ==================================================================== */}
      <main className="flex-1">
        {route === 'landing' && (
          <LandingPage
            currentUser={currentUser}
            isAdmin={isAdmin}
            onSelectCurriculum={handleSelectCurriculumCard}
            onGoToMyCurriculum={() => {
              if (!currentUser) return;
              if (isAdmin) {
                setRoute('admin');
              } else {
                setSelectedCurriculumType(currentUser.curriculum_type);
                setSelectedGradeOrLevel(currentUser.grade_or_level);
                setRoute('topics');
              }
            }}
            onOpenAuth={(mode) => {
              setAuthMode(mode);
              setRoute('auth');
            }}
          />
        )}

        {route === 'auth' && (
          <AuthPage
            authMode={authMode}
            setAuthMode={setAuthMode}
            users={users}
            setUsers={setUsers}
            setCurrentUserId={setCurrentUserId}
            preselectedCurriculum={selectedCurriculumType}
            onSuccess={(user) => {
              if (user.role === 'admin' && user.email.toLowerCase() === AUTHORIZED_ADMIN_EMAIL) {
                setRoute('admin');
              } else {
                setSelectedCurriculumType(user.curriculum_type);
                setSelectedGradeOrLevel(user.grade_or_level);
                setRoute('topics');
              }
            }}
            showToast={showToast}
          />
        )}

        {route === 'curriculum_select' && (
          <CurriculumLevelSelectPage
            curriculumType={selectedCurriculumType}
            currentUser={currentUser}
            isAdmin={isAdmin}
            topics={topics}
            questions={questions}
            attempts={attempts}
            onSelectLevel={handleSelectGradeOrLevel}
            onBack={() => setRoute('landing')}
          />
        )}

        {route === 'topics' && (
          <TopicsPage
            curriculumType={selectedCurriculumType}
            gradeOrLevel={selectedGradeOrLevel}
            topics={topics}
            questions={questions}
            attempts={attempts}
            currentUser={currentUser}
            onStartExercise={handleStartExercise}
            onBack={() => setRoute('curriculum_select')}
          />
        )}

        {route === 'exercise' && (
          <ExerciseRunnerPage
            topic={topics.find((t) => t.id === selectedTopicId)}
            exerciseType={activeExerciseType}
            allQuestions={questions}
            currentUser={currentUser}
            onComplete={(newAttempt) => {
              setAttempts((prev) => [newAttempt, ...prev]);
              setLatestAttemptId(newAttempt.id);
              setRoute('results');
            }}
            onCancel={() => setRoute('topics')}
          />
        )}

        {route === 'results' && (
          <ExerciseResultsPage
            attempt={attempts.find((a) => a.id === latestAttemptId)}
            topic={topics.find((t) => t.id === selectedTopicId)}
            questions={questions}
            onRetry={() => setRoute('exercise')}
            onBackToTopics={() => setRoute('topics')}
            onGoToDashboard={() => setRoute('dashboard')}
          />
        )}

        {route === 'dashboard' && currentUser && (
          <StudentDashboardPage
            currentUser={currentUser}
            topics={topics}
            attempts={attempts.filter((a) => a.student_id === currentUser.id)}
            onPracticeTopic={(topic) => {
              setSelectedCurriculumType(topic.curriculum_type);
              setSelectedGradeOrLevel(topic.grade_or_level);
              setSelectedTopicId(topic.id);
              setActiveExerciseType('mcq');
              setRoute('exercise');
            }}
          />
        )}

        {route === 'profile' && currentUser && (
          <StudentProfilePage
            currentUser={currentUser}
            setUsers={setUsers}
            showToast={showToast}
          />
        )}

        {route === 'admin' && isAdmin && (
          <AdminPanelPage
            users={users}
            setUsers={setUsers}
            topics={topics}
            setTopics={setTopics}
            questions={questions}
            setQuestions={setQuestions}
            attempts={attempts}
            setAttempts={setAttempts}
            showToast={showToast}
            setConfirmModal={setConfirmModal}
          />
        )}
      </main>

      {/* ====================================================================
          FOOTER
         ==================================================================== */}
      <footer className="bg-[#F8FAFC] border-t border-slate-200 py-8 mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-[#0F294A] text-white flex items-center justify-center">
              <Atom className="w-4 h-4" />
            </div>
            <span className="font-bold text-[#0F294A]">PHYSICS LEARNING</span>
            <span>— Learn. Practice. Improve.</span>
          </div>
          <p>Монголын сурагчдад зориулсан Физикийн цахим сургалт, үнэлгээний платформ © 2026</p>
        </div>
      </footer>
    </div>
  );
}

// ============================================================================
// PAGE 1: LANDING PAGE
// ============================================================================
function LandingPage({
  currentUser,
  isAdmin,
  onSelectCurriculum,
  onGoToMyCurriculum,
  onOpenAuth
}) {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-12">
      {/* Top Feature Cards (Moved up into Hero Space) */}
      <section className="max-w-5xl mx-auto space-y-8">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
          <div className="bg-[#F8FAFC] rounded-2xl p-6 border border-slate-200/80 space-y-2.5 shadow-xs">
            <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 text-[#1E3A8A] flex items-center justify-center">
              <HelpCircle className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-[#0F294A] text-sm">Санамсаргүй түүвэрлэлт</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Оролт бүрд асуултын сангаас 20 хүртэлх тест, 4 хүртэлх тооцоолох бодлого санамсаргүй сонгогдоно.
            </p>
          </div>

          <div className="bg-[#F8FAFC] rounded-2xl p-6 border border-slate-200/80 space-y-2.5 shadow-xs">
            <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 text-[#10B981] flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-[#0F294A] text-sm">Шууд үнэлгээ ба Тайлбар</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Хариултаа илгээмэгц оноо, хувь, зөв хариулт болон бодолтын дэлгэрэнгүй тайлбар харагдана.
            </p>
          </div>

          <div className="bg-[#F8FAFC] rounded-2xl p-6 border border-slate-200/80 space-y-2.5 shadow-xs">
            <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 text-[#1E3A8A] flex items-center justify-center">
              <TrendingUp className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-[#0F294A] text-sm">Бодит ахицын хяналт</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Сул сэдвүүдийг автоматаар илрүүлж, дахин давтах зөвлөмж болон амжилтын тэмдэг олгоно.
            </p>
          </div>
        </div>

        {/* Quick Action Banner for Logged-in / Guest Users */}
        {currentUser ? (
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              onClick={onGoToMyCurriculum}
              className="px-6 py-3 rounded-xl bg-[#0F294A] hover:bg-[#1E3A8A] text-white text-sm font-semibold inline-flex items-center gap-2 shadow-sm transition-colors"
            >
              <span>
                {isAdmin
                  ? 'Админ удирдлагын самбар руу орох'
                  : `Миний хөтөлбөр рүү орох (${currentUser.grade_or_level})`}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              onClick={() => onOpenAuth('register')}
              className="px-6 py-3 rounded-xl bg-[#0F294A] hover:bg-[#1E3A8A] text-white text-sm font-semibold inline-flex items-center gap-2 shadow-sm transition-colors"
            >
              <UserPlus className="w-4 h-4" />
              <span>Сурагчаар бүртгүүлэх</span>
            </button>
            <button
              onClick={() => onOpenAuth('login')}
              className="px-6 py-3 rounded-xl bg-white hover:bg-[#F8FAFC] text-[#0F294A] border border-slate-300 text-sm font-semibold inline-flex items-center gap-2 transition-colors"
            >
              <LogIn className="w-4 h-4" />
              <span>Нэвтрэх</span>
            </button>
          </div>
        )}
      </section>

      {/* Two Large Selectable Curriculum Cards */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-5xl mx-auto">
        {/* CARD 1: INTERNATIONAL CURRICULUM */}
        <div className="bg-white rounded-2xl border-2 border-slate-200 hover:border-[#1E3A8A] p-8 shadow-xs hover:shadow-md transition-all flex flex-col justify-between">
          <div className="space-y-4">
            <div className="w-12 h-12 rounded-xl bg-[#EFF6FF] text-[#1E3A8A] flex items-center justify-center">
              <GraduationCap className="w-7 h-7" />
            </div>

            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#1E3A8A]">
                International Curriculum
              </span>
              <h2 className="text-2xl font-extrabold text-[#0F294A] mt-1">
                Олон улсын хөтөлбөр
              </h2>
              <p className="text-sm font-semibold text-slate-500 mt-1">
                Cambridge Physics (IGCSE, AS Level & A Level)
              </p>
            </div>

            <p className="text-sm text-slate-600 leading-relaxed">
              Кембрижийн олон улсын стандартын дагуу боловсруулсан IGCSE, AS Level болон A Level түвшний сэдэвчилсэн тест, тооцоолох бодлого, томьёоны хураангуй.
            </p>

            <ul className="space-y-2 text-xs font-medium text-slate-700 pt-2">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
                <span>Cambridge IGCSE Physics</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
                <span>Cambridge AS Level Physics (9702)</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
                <span>Cambridge A Level Physics (9702)</span>
              </li>
            </ul>
          </div>

          <button
            onClick={() => onSelectCurriculum('international')}
            className="mt-8 w-full py-3.5 px-5 rounded-xl bg-[#0F294A] hover:bg-[#1E3A8A] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            <span>Сонгох</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* CARD 2: NATIONAL CURRICULUM */}
        <div className="bg-white rounded-2xl border-2 border-slate-200 hover:border-[#1E3A8A] p-8 shadow-xs hover:shadow-md transition-all flex flex-col justify-between">
          <div className="space-y-4">
            <div className="w-12 h-12 rounded-xl bg-[#EFF6FF] text-[#1E3A8A] flex items-center justify-center">
              <BookOpen className="w-7 h-7" />
            </div>

            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#1E3A8A]">
                National Curriculum
              </span>
              <h2 className="text-2xl font-extrabold text-[#0F294A] mt-1">
                Үндэсний хөтөлбөр
              </h2>
              <p className="text-sm font-semibold text-slate-500 mt-1">
                Монгол Улсын сургалтын хөтөлбөр (6–12-р анги)
              </p>
            </div>

            <p className="text-sm text-slate-600 leading-relaxed">
              Ерөнхий боловсролын сургуулийн 6-аас 12-р ангийн физикийн хичээлийн агуулгад бүрэн нийцсэн сэдэвчилсэн тестүүд болон бодлого бодох дасгалууд.
            </p>

            <ul className="space-y-2 text-xs font-medium text-slate-700 pt-2">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
                <span>Дунд анги: 6, 7, 8, 9-р анги</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
                <span>Ахлах анги: 10, 11, 12-р анги (ЭЕШ-д бэлтгэх)</span>
              </li>
            </ul>
          </div>

          <button
            onClick={() => onSelectCurriculum('national')}
            className="mt-8 w-full py-3.5 px-5 rounded-xl bg-[#0F294A] hover:bg-[#1E3A8A] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            <span>Сонгох</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>
    </div>
  );
}

// ============================================================================
// PAGE 2: AUTHENTICATION PAGE (LOGIN, REGISTER, PASSWORD RESET, ADMIN SETUP)
// ============================================================================
function AuthPage({
  authMode,
  setAuthMode,
  users,
  setUsers,
  setCurrentUserId,
  preselectedCurriculum,
  onSuccess,
  showToast
}) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [curriculumType, setCurriculumType] = useState(
    preselectedCurriculum || 'national'
  );
  const [gradeOrLevel, setGradeOrLevel] = useState(
    preselectedCurriculum === 'international'
      ? INTERNATIONAL_LEVELS[0]
      : '10-р анги'
  );
  const [className, setClassName] = useState('');
  const [showPwd, setShowPwd] = useState(false);

  const adminExists = useMemo(
    () => users.some((u) => u.email.toLowerCase() === AUTHORIZED_ADMIN_EMAIL && u.role === 'admin'),
    [users]
  );

  const handleCurriculumSwitch = (type) => {
    setCurriculumType(type);
    setGradeOrLevel(
      type === 'international' ? INTERNATIONAL_LEVELS[0] : '10-р анги'
    );
  };

  // Student Registration (Blocks public admin creation)
  const handleRegister = (e) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();

    if (!fullName.trim() || !cleanEmail || !password) {
      showToast('Шаардлагатай талбаруудыг бүрэн бөглөнө үү.', 'error');
      return;
    }

    if (cleanEmail === AUTHORIZED_ADMIN_EMAIL) {
      showToast(
        'Энэ имэйл нь эрх бүхий администраторын хаяг тул энгийн сурагчаар бүртгэх боломжгүй.',
        'error'
      );
      return;
    }

    if (users.some((u) => u.email.toLowerCase() === cleanEmail)) {
      showToast('Энэ имэйл хаяг аль хэдийн бүртгэгдсэн байна.', 'error');
      return;
    }

    if (password.length < 6) {
      showToast('Нууц үг хамгийн багадаа 6 тэмдэгттэй байх ёстой.', 'error');
      return;
    }

    const newStudent = {
      id: `usr-${Date.now()}`,
      full_name: fullName.trim(),
      email: cleanEmail,
      password_hash: simpleHash(password),
      curriculum_type: curriculumType,
      grade_or_level: gradeOrLevel,
      class_name: className.trim(),
      role: 'student',
      allow_all_curricula: false,
      is_active: true,
      created_at: new Date().toISOString()
    };

    setUsers((prev) => [...prev, newStudent]);
    setCurrentUserId(newStudent.id);
    showToast(`Тавтай морил, ${newStudent.full_name}! Бүртгэл амжилттай.`);
    onSuccess(newStudent);
  };

  // Initial Authorized Admin Setup (Only for bymba.ts1@gmail.com)
  const handleAdminSetup = (e) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (cleanEmail !== AUTHORIZED_ADMIN_EMAIL) {
      showToast(
        `Зөвхөн зөвшөөрөгдсөн администратор (${AUTHORIZED_ADMIN_EMAIL}) эрх үүсгэх боломжтой.`,
        'error'
      );
      return;
    }
    if (adminExists) {
      showToast('Администраторын бүртгэл аль хэдийн үүссэн байна. Нэвтэрнэ үү.', 'info');
      setAuthMode('login');
      return;
    }
    if (password.length < 6) {
      showToast('Админ нууц үг хамгийн багадаа 6 тэмдэгттэй байна.', 'error');
      return;
    }

    const adminUser = {
      id: 'admin-primary-001',
      full_name: fullName.trim() || 'Системийн Администратор',
      email: AUTHORIZED_ADMIN_EMAIL,
      password_hash: simpleHash(password),
      curriculum_type: 'international',
      grade_or_level: 'Cambridge AS Level Physics',
      class_name: 'Admin',
      role: 'admin',
      allow_all_curricula: true,
      is_active: true,
      created_at: new Date().toISOString()
    };

    setUsers((prev) => [...prev, adminUser]);
    setCurrentUserId(adminUser.id);
    showToast('Администраторын эрх амжилттай идэвхэжлээ!');
    onSuccess(adminUser);
  };

  // Login Handler
  const handleLogin = (e) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    const found = users.find((u) => u.email.toLowerCase() === cleanEmail);

    if (!found) {
      if (cleanEmail === AUTHORIZED_ADMIN_EMAIL && !adminExists) {
        showToast(
          'Админ бүртгэл хараахан үүсээгүй байна. "Админ анхны тохиргоо" хэсгээр нууц үгээ үүсгэнэ үү.',
          'info'
        );
        setAuthMode('admin_init');
        return;
      }
      showToast('Имэйл хаяг эсвэл нууц үг буруу байна.', 'error');
      return;
    }

    if (!found.is_active) {
      showToast('Таны бүртгэл түр идэвхгүй болсон байна. Багш/Админтай холбогдоно уу.', 'error');
      return;
    }

    if (found.password_hash !== simpleHash(password)) {
      showToast('Имэйл хаяг эсвэл нууц үг буруу байна.', 'error');
      return;
    }

    setCurrentUserId(found.id);
    showToast(`Амжилттай нэвтэрлээ, ${found.full_name}!`);
    onSuccess(found);
  };

  // Password Reset Handler
  const handleResetPassword = (e) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    const found = users.find((u) => u.email.toLowerCase() === cleanEmail);
    if (!found) {
      showToast('Энэ имэйл хаягтай хэрэглэгч олдсонгүй.', 'error');
      return;
    }
    if (password.length < 6) {
      showToast('Шинэ нууц үг хамгийн багадаа 6 тэмдэгт байх ёстой.', 'error');
      return;
    }

    setUsers((prev) =>
      prev.map((u) =>
        u.id === found.id ? { ...u, password_hash: simpleHash(password) } : u
      )
    );
    showToast('Нууц үг амжилттай шинэчлэгдлээ! Шинэ нууц үгээрээ нэвтэрнэ үү.');
    setAuthMode('login');
    setPassword('');
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-6">
        <div className="text-center space-y-1.5">
          <div className="w-12 h-12 rounded-xl bg-[#0F294A] text-white flex items-center justify-center mx-auto mb-3">
            <Atom className="w-7 h-7" />
          </div>
          <h2 className="text-2xl font-extrabold text-[#0F294A]">
            {authMode === 'login'
              ? 'Системд нэвтрэх'
              : authMode === 'register'
              ? 'Сурагчийн бүртгэл'
              : authMode === 'admin_init'
              ? 'Админ анхны тохиргоо'
              : 'Нууц үг сэргээх'}
          </h2>
          <p className="text-xs text-slate-500">
            PHYSICS LEARNING — Learn. Practice. Improve.
          </p>
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-2 bg-[#F8FAFC] p-1 rounded-xl border border-slate-200 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setAuthMode('login')}
            className={`py-2 rounded-lg transition-colors ${
              authMode === 'login'
                ? 'bg-white text-[#0F294A] shadow-xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Нэвтрэх
          </button>
          <button
            type="button"
            onClick={() => setAuthMode('register')}
            className={`py-2 rounded-lg transition-colors ${
              authMode === 'register'
                ? 'bg-white text-[#0F294A] shadow-xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Бүртгүүлэх
          </button>
        </div>

        {/* LOGIN FORM */}
        {authMode === 'login' && (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Имэйл хаяг
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-[#1E3A8A] focus:outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Нууц үг
                </label>
                <button
                  type="button"
                  onClick={() => setAuthMode('reset')}
                  className="text-xs text-[#1E3A8A] hover:underline font-medium"
                >
                  Нууц үг мартсан?
                </button>
              </div>
              <div className="relative">
                <input
                  type={showPwd ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-[#1E3A8A] focus:outline-none pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd(!showPwd)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-[#0F294A] hover:bg-[#1E3A8A] text-white text-sm font-semibold transition-colors"
            >
              Нэвтрэх
            </button>

            {!adminExists && (
              <div className="pt-2 text-center border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setEmail(AUTHORIZED_ADMIN_EMAIL);
                    setAuthMode('admin_init');
                  }}
                  className="text-xs text-slate-500 hover:text-[#1E3A8A] inline-flex items-center gap-1"
                >
                  <Shield className="w-3.5 h-3.5" />
                  <span>Администратор анхны эрх идэвхжүүлэх</span>
                </button>
              </div>
            )}
          </form>
        )}

        {/* STUDENT REGISTRATION FORM */}
        {authMode === 'register' && (
          <form onSubmit={handleRegister} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Овог, Нэр *
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Жнь: Батболдын Тэмүүлэн"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-[#1E3A8A] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Сургалтын хөтөлбөр *
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleCurriculumSwitch('national')}
                  className={`py-2 px-3 rounded-xl border text-xs font-semibold transition-all ${
                    curriculumType === 'national'
                      ? 'border-[#1E3A8A] bg-[#EFF6FF] text-[#0F294A]'
                      : 'border-slate-200 text-slate-600'
                  }`}
                >
                  Үндэсний хөтөлбөр
                </button>
                <button
                  type="button"
                  onClick={() => handleCurriculumSwitch('international')}
                  className={`py-2 px-3 rounded-xl border text-xs font-semibold transition-all ${
                    curriculumType === 'international'
                      ? 'border-[#1E3A8A] bg-[#EFF6FF] text-[#0F294A]'
                      : 'border-slate-200 text-slate-600'
                  }`}
                >
                  Олон улсын (Cambridge)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Анги / Түвшин *
                </label>
                <select
                  value={gradeOrLevel}
                  onChange={(e) => setGradeOrLevel(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:ring-2 focus:ring-[#1E3A8A] focus:outline-none"
                >
                  {(curriculumType === 'international'
                    ? INTERNATIONAL_LEVELS
                    : NATIONAL_GRADES
                  ).map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Бүлэг (Заавал биш)
                </label>
                <input
                  type="text"
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                  placeholder="Жнь: 10А"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-[#1E3A8A] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Имэйл хаяг *
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="student@example.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-[#1E3A8A] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Нууц үг (Хамгийн багадаа 6 тэмдэгт) *
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-[#1E3A8A] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-[#0F294A] hover:bg-[#1E3A8A] text-white text-sm font-semibold transition-colors"
            >
              Бүртгүүлэх
            </button>
          </form>
        )}

        {/* INITIAL ADMIN SETUP FORM */}
        {authMode === 'admin_init' && (
          <form onSubmit={handleAdminSetup} className="space-y-4">
            <div className="p-3 rounded-xl bg-[#EFF6FF] border border-blue-200 text-xs text-[#0F294A] leading-relaxed">
              Зөвхөн зөвшөөрөгдсөн администратор <strong>{AUTHORIZED_ADMIN_EMAIL}</strong> хаягаар анхны нууц үг үүсгэж удирдлагын самбарыг идэвхжүүлнэ.
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Админы нэр
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Физикийн Багш / Админ"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Админ имэйл
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Шинэ нууц үг үүсгэх *
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-[#0F294A] hover:bg-[#1E3A8A] text-white text-sm font-semibold"
            >
              Админ эрх үүсгэх ба Нэвтрэх
            </button>
          </form>
        )}

        {/* PASSWORD RESET FORM */}
        {authMode === 'reset' && (
          <form onSubmit={handleResetPassword} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Бүртгэлтэй имэйл хаяг
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Шинэ нууц үг
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-[#0F294A] hover:bg-[#1E3A8A] text-white text-sm font-semibold"
            >
              Нууц үг шинэчлэх
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// PAGE 3: CURRICULUM LEVEL / GRADE SELECTION PAGE
// ============================================================================
function CurriculumLevelSelectPage({
  curriculumType,
  currentUser,
  isAdmin,
  topics,
  questions,
  attempts,
  onSelectLevel,
  onBack
}) {
  const isIntl = curriculumType === 'international';
  const levels = isIntl ? INTERNATIONAL_LEVELS : NATIONAL_GRADES;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-[#1E3A8A]">
            {isIntl ? 'International Curriculum' : 'National Curriculum'}
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F294A] mt-1">
            {isIntl
              ? 'Олон улсын хөтөлбөр — Түвшин сонгох'
              : 'Үндэсний хөтөлбөр — Анги сонгох'}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {isIntl
              ? 'Cambridge IGCSE болон AS Level хөтөлбөрүүд тус тусдаа бие даасан сэдвийн сантай.'
              : 'Өөрийн суралцаж буй ангийг сонгон физикийн сэдэвчилсэн дасгалууд руу орно уу.'}
          </p>
        </div>

        <button
          onClick={onBack}
          className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-[#F8FAFC] inline-flex items-center gap-2 self-start"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Буцах</span>
        </button>
      </div>

      <div
        className={`grid grid-cols-1 ${
          isIntl ? 'md:grid-cols-3 max-w-6xl' : 'sm:grid-cols-2 lg:grid-cols-4'
        } gap-6`}
      >
        {levels.map((lvl) => {
          const levelTopics = topics.filter(
            (t) =>
              t.curriculum_type === curriculumType &&
              t.grade_or_level === lvl &&
              t.is_active
          );
          const topicIds = new Set(levelTopics.map((t) => t.id));
          const levelQuestions = questions.filter(
            (q) => topicIds.has(q.topic_id) && q.is_active
          );
          const testCount = levelQuestions.filter((q) => q.question_type === 'mcq').length;
          const probCount = levelQuestions.filter((q) => q.question_type === 'problem').length;

          const hasPermission =
            isAdmin ||
            currentUser?.allow_all_curricula ||
            (currentUser?.curriculum_type === curriculumType &&
              currentUser?.grade_or_level === lvl);

          // Real user progress for this level
          const userAttempts = attempts.filter(
            (a) => a.student_id === currentUser?.id && topicIds.has(a.topic_id)
          );
          const completedTopicIds = new Set(userAttempts.map((a) => a.topic_id));

          return (
            <div
              key={lvl}
              className={`rounded-2xl border p-6 transition-all flex flex-col justify-between ${
                hasPermission
                  ? 'bg-white border-slate-200 hover:border-[#1E3A8A] shadow-xs hover:shadow-md'
                  : 'bg-[#F8FAFC] border-slate-200 opacity-75'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-[#EFF6FF] text-[#1E3A8A]">
                    {isIntl ? 'Cambridge' : 'ЕБС Физик'}
                  </span>
                  {hasPermission ? (
                    <Unlock className="w-4 h-4 text-[#10B981]" />
                  ) : (
                    <Lock className="w-4 h-4 text-slate-400" />
                  )}
                </div>

                <h3 className="text-xl font-extrabold text-[#0F294A]">{lvl}</h3>

                {isIntl && (
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {lvl.includes('IGCSE')
                      ? 'Foundational Physics concepts, structured multiple-choice tests, and core problem solving (0625 / 0972).'
                      : lvl.includes('AS Level')
                      ? 'Mechanics, waves, electricity, and particle physics aligned with Cambridge International AS Level (9702).'
                      : 'Advanced circular motion, fields, thermodynamics, oscillations, quantum, nuclear, and cosmology (9702).'}
                  </p>
                )}

                <div className="pt-3 border-t border-slate-100 space-y-1.5 text-xs text-slate-600">
                  <div className="flex justify-between">
                    <span>Нийт сэдэв:</span>
                    <strong className="text-[#0F294A]">{levelTopics.length}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Тест / Бодлого:</span>
                    <strong className="text-[#0F294A]">
                      {testCount} тест • {probCount} бодлого
                    </strong>
                  </div>
                  {hasPermission && levelTopics.length > 0 && (
                    <div className="flex justify-between">
                      <span>Судалсан ахиц:</span>
                      <strong className="text-[#10B981]">
                        {completedTopicIds.size} / {levelTopics.length} сэдэв
                      </strong>
                    </div>
                  )}
                </div>
              </div>

              <button
                onClick={() => onSelectLevel(lvl)}
                className={`mt-6 w-full py-2.5 px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
                  hasPermission
                    ? 'bg-[#0F294A] hover:bg-[#1E3A8A] text-white'
                    : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                }`}
              >
                <span>{hasPermission ? 'Хичээл рүү орох' : 'Хандах эрхгүй'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ============================================================================
// PAGE 4: TOPIC PAGE (LIST OF TOPICS WITH TESTS, PROBLEMS & MATERIALS)
// ============================================================================
function TopicsPage({
  curriculumType,
  gradeOrLevel,
  topics,
  questions,
  attempts,
  currentUser,
  onStartExercise,
  onBack
}) {
  const [formulaModalTopic, setFormulaModalTopic] = useState(null);

  const filteredTopics = useMemo(
    () =>
      topics
        .filter(
          (t) =>
            t.curriculum_type === curriculumType &&
            t.grade_or_level === gradeOrLevel &&
            t.is_active
        )
        .sort((a, b) => a.order_index - b.order_index),
    [topics, curriculumType, gradeOrLevel]
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-[#1E3A8A]">
            {curriculumType === 'international'
              ? 'International Curriculum'
              : 'Үндэсний хөтөлбөр'}
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F294A] mt-1">
            {gradeOrLevel} — Физикийн сэдвүүд
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Сэдэв тус бүр дээр <strong>Тест (20 хүртэлх асуулт)</strong> эсвэл{' '}
            <strong>Бодлого (4 хүртэлх бодлого)</strong> сонгон ажиллана уу.
          </p>
        </div>

        <button
          onClick={onBack}
          className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-[#F8FAFC] inline-flex items-center gap-2 self-start"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Буцах</span>
        </button>
      </div>

      {/* Empty State */}
      {filteredTopics.length === 0 ? (
        <div className="bg-[#F8FAFC] rounded-2xl border border-slate-200 p-12 text-center space-y-2">
          <BookOpen className="w-10 h-10 text-slate-400 mx-auto" />
          <h3 className="text-lg font-bold text-[#0F294A]">Одоогоор сэдэв ороогүй байна</h3>
          <p className="text-sm text-slate-500">
            Администратор энэ анги/түвшний сэдвүүдийг нэмсний дараа энд харагдах болно.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {filteredTopics.map((topic) => {
            const topicQs = questions.filter(
              (q) => q.topic_id === topic.id && q.is_active
            );
            const mcqCount = topicQs.filter((q) => q.question_type === 'mcq').length;
            const probCount = topicQs.filter((q) => q.question_type === 'problem').length;

            const userTopicAttempts = attempts.filter(
              (a) => a.student_id === currentUser?.id && a.topic_id === topic.id
            );
            const bestScore =
              userTopicAttempts.length > 0
                ? Math.max(...userTopicAttempts.map((a) => a.percentage))
                : null;

            return (
              <div
                key={topic.id}
                className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs hover:border-blue-300 transition-all flex flex-col justify-between space-y-5"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    {bestScore !== null ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-50 text-[#10B981] border border-emerald-200">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Гүйцэтгэсэн • Дээд оноо: {bestScore}%</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold bg-[#F8FAFC] text-slate-500 border border-slate-200">
                        Эхлээгүй
                      </span>
                    )}

                    {topic.materials && topic.materials.length > 0 && (
                      <button
                        onClick={() => setFormulaModalTopic(topic)}
                        className="text-xs font-semibold text-[#1E3A8A] hover:underline inline-flex items-center gap-1"
                      >
                        <BookMarked className="w-3.5 h-3.5" />
                        <span>Томьёо ба Материал ({topic.materials.length})</span>
                      </button>
                    )}
                  </div>

                  <h3 className="text-lg font-extrabold text-[#0F294A]">{topic.title}</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    {topic.description}
                  </p>
                </div>

                <div className="pt-4 border-t border-slate-100 space-y-3">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>
                      Тестийн сан: <strong className="text-slate-800">{mcqCount} асуулт</strong> (20 хүртэл түүвэрлэнэ)
                    </span>
                    <span>
                      Бодлого: <strong className="text-slate-800">{probCount} бодлого</strong> (4 хүртэл)
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <button
                      onClick={() => onStartExercise(topic.id, 'mcq')}
                      disabled={mcqCount === 0}
                      className="py-2.5 px-4 rounded-xl bg-[#0F294A] hover:bg-[#1E3A8A] disabled:bg-slate-100 disabled:text-slate-400 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
                    >
                      <HelpCircle className="w-4 h-4" />
                      <span>Тест ажиллах</span>
                    </button>

                    <button
                      onClick={() => onStartExercise(topic.id, 'problem')}
                      disabled={probCount === 0}
                      className="py-2.5 px-4 rounded-xl bg-[#EFF6FF] hover:bg-blue-100 disabled:bg-slate-100 disabled:text-slate-400 text-[#0F294A] border border-blue-200 disabled:border-slate-200 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
                    >
                      <Calculator className="w-4 h-4" />
                      <span>Бодлого бодох</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Formula Sheet / Material Modal */}
      {formulaModalTopic && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-extrabold text-[#0F294A]">
                {formulaModalTopic.title}
              </h3>
              <button
                onClick={() => setFormulaModalTopic(null)}
                className="text-slate-400 hover:text-slate-700 text-sm font-bold"
              >
                ✕
              </button>
            </div>
            <div className="space-y-3 max-h-80 overflow-y-auto">
              {formulaModalTopic.materials?.map((mat) => (
                <div
                  key={mat.id}
                  className="p-4 rounded-xl bg-[#EFF6FF] border border-blue-200 space-y-1.5"
                >
                  <p className="text-xs font-bold text-[#1E3A8A] uppercase">
                    {mat.title}
                  </p>
                  {mat.content_text && (
                    <p className="text-sm font-mono text-[#0F294A] whitespace-pre-wrap">
                      {mat.content_text}
                    </p>
                  )}
                  {mat.file_url && (
                    <a
                      href={mat.file_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#1E3A8A] underline pt-1"
                    >
                      Материал нээх ↗
                    </a>
                  )}
                </div>
              ))}
            </div>
            <div className="flex justify-end pt-2">
              <button
                onClick={() => setFormulaModalTopic(null)}
                className="px-4 py-2 rounded-xl bg-[#0F294A] text-white text-xs font-semibold"
              >
                Хаах
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// PAGE 5: EXERCISE RUNNER (MAX 20 MCQs / MAX 4 PROBLEMS, AUTOMATIC GRADING)
// ============================================================================
function ExerciseRunnerPage({
  topic,
  exerciseType,
  allQuestions,
  currentUser,
  onComplete,
  onCancel
}) {
  // Enforce strict display limits: Max 20 for MCQ, Max 4 for Problem Solving
  const sessionQuestions = useMemo(() => {
    const pool = allQuestions.filter(
      (q) =>
        q.topic_id === topic?.id &&
        q.question_type === exerciseType &&
        q.is_active
    );
    const shuffled = [...pool].sort(() => Math.random() - 0.5);
    const limit = exerciseType === 'mcq' ? 20 : 4;
    return shuffled.slice(0, limit);
  }, [topic, exerciseType, allQuestions]);

  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState({});
  const [secondsElapsed, setSecondsElapsed] = useState(0);
  const [showUnansweredWarning, setShowUnansweredWarning] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setSecondsElapsed((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  if (!topic || sessionQuestions.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 text-center space-y-4">
        <p className="text-slate-600">Энэ сэдэвт идэвхтэй асуулт олдсонгүй.</p>
        <button
          onClick={onCancel}
          className="px-4 py-2 rounded-xl bg-[#0F294A] text-white text-sm font-semibold"
        >
          Буцах
        </button>
      </div>
    );
  }

  const currentQ = sessionQuestions[currentIdx];
  const answeredCount = sessionQuestions.filter(
    (q) => answers[q.id] !== undefined && String(answers[q.id]).trim() !== ''
  ).length;
  const unansweredCount = sessionQuestions.length - answeredCount;

  const formatTime = (s) => {
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  // Automatic Grading & Database Submission
  const handleGradeAndSubmit = () => {
    let correctCount = 0;
    let needsManualReview = false;

    const gradedAnswers = sessionQuestions.map((q) => {
      const rawSubmitted = answers[q.id] !== undefined ? String(answers[q.id]).trim() : '';
      let isCorrect = false;
      let manualPending = false;

      if (q.question_type === 'mcq') {
        isCorrect = rawSubmitted !== '' && rawSubmitted === String(q.correct_answer);
      } else {
        // Numerical tolerance check
        const expectedNum = parseFloat(String(q.correct_answer).replace(',', '.'));
        const userNum = parseFloat(rawSubmitted.replace(',', '.'));

        if (!isNaN(expectedNum)) {
          const tol = q.numerical_tolerance !== undefined ? Number(q.numerical_tolerance) : 0.02;
          isCorrect = !isNaN(userNum) && Math.abs(userNum - expectedNum) <= tol;
        } else {
          // Open-ended text problem: NEVER mark automatically as correct
          isCorrect = false;
          if (rawSubmitted !== '') {
            manualPending = true;
            needsManualReview = true;
          }
        }
      }

      if (isCorrect) correctCount++;

      return {
        question_id: q.id,
        submitted_answer: rawSubmitted,
        is_correct: isCorrect,
        manual_pending: manualPending,
        points_awarded: isCorrect ? 1 : 0
      };
    });

    const total = sessionQuestions.length;
    const percentage = total > 0 ? Math.round((correctCount / total) * 100) : 0;

    const attemptRecord = {
      id: `att-${Date.now()}`,
      student_id: currentUser.id,
      topic_id: topic.id,
      exercise_type: exerciseType,
      score: correctCount,
      total_questions: total,
      correct_answers: correctCount,
      percentage,
      time_spent: secondsElapsed,
      needs_manual_review: needsManualReview,
      completed_at: new Date().toISOString(),
      answers: gradedAnswers
    };

    onComplete(attemptRecord);
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Top Info Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase text-[#1E3A8A]">
            {exerciseType === 'mcq' ? 'Тест (Multiple Choice)' : 'Бодлого (Problem Solving)'}
          </span>
          <h2 className="text-base sm:text-lg font-extrabold text-[#0F294A]">
            {topic.title}
          </h2>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-sm font-bold text-[#0F294A]">
            <Clock className="w-4 h-4 text-[#1E3A8A]" />
            <span>{formatTime(secondsElapsed)}</span>
          </div>
          <span className="text-xs sm:text-sm font-semibold text-slate-600">
            Хариулсан: <strong className="text-[#1E3A8A]">{answeredCount}</strong> /{' '}
            {sessionQuestions.length}
          </span>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
        <div
          className="bg-[#1E3A8A] h-full transition-all duration-200"
          style={{
            width: `${Math.round(((currentIdx + 1) / sessionQuestions.length) * 100)}%`
          }}
        />
      </div>

      {/* Question Navigator Pills */}
      <div className="flex flex-wrap gap-2">
        {sessionQuestions.map((q, idx) => {
          const isAnswered =
            answers[q.id] !== undefined && String(answers[q.id]).trim() !== '';
          const isCurrent = idx === currentIdx;
          return (
            <button
              key={q.id}
              onClick={() => setCurrentIdx(idx)}
              className={`w-9 h-9 rounded-xl text-xs font-bold transition-all ${
                isCurrent
                  ? 'bg-[#0F294A] text-white ring-2 ring-blue-300'
                  : isAnswered
                  ? 'bg-[#EFF6FF] text-[#1E3A8A] border border-blue-200'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              {idx + 1}
            </button>
          );
        })}
      </div>

      {/* Question Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-6">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#1E3A8A] bg-[#EFF6FF] px-2.5 py-1 rounded-lg">
              {exerciseType === 'mcq' ? 'Асуулт' : 'Бодлого'} {currentIdx + 1} /{' '}
              {sessionQuestions.length}
            </span>
            {currentQ.difficulty && (
              <span className="text-xs font-medium text-slate-500">
                Түвшин: {currentQ.difficulty}
              </span>
            )}
          </div>

          <h3 className="text-lg sm:text-xl font-bold text-[#0F294A] leading-snug pt-1">
            {currentQ.question_text}
          </h3>

          {currentQ.formula_hint && (
            <div className="inline-block px-3 py-1 rounded-lg bg-[#F8FAFC] border border-slate-200 text-xs font-mono text-slate-700">
              Томьёоны санамж: {currentQ.formula_hint}
            </div>
          )}

          {currentQ.image_url && (
            <div className="pt-2">
              <img
                src={currentQ.image_url}
                alt="Физик схем"
                className="max-h-56 rounded-xl border border-slate-200 object-contain"
              />
            </div>
          )}
        </div>

        {/* Input Area: MCQ vs Numerical/Text Problem */}
        {currentQ.question_type === 'mcq' ? (
          <div className="space-y-3">
            {currentQ.options?.map((opt, oIdx) => {
              const letters = ['A', 'B', 'C', 'D'];
              const isSelected = String(answers[currentQ.id]) === String(oIdx);
              return (
                <button
                  key={oIdx}
                  onClick={() =>
                    setAnswers((prev) => ({ ...prev, [currentQ.id]: String(oIdx) }))
                  }
                  className={`w-full text-left p-4 rounded-xl border-2 transition-all flex items-center gap-3.5 ${
                    isSelected
                      ? 'border-[#1E3A8A] bg-[#EFF6FF] text-[#0F294A]'
                      : 'border-slate-200 hover:border-blue-300 text-slate-700'
                  }`}
                >
                  <span
                    className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs font-extrabold shrink-0 ${
                      isSelected
                        ? 'bg-[#0F294A] text-white'
                        : 'bg-[#F8FAFC] text-slate-600 border border-slate-200'
                    }`}
                  >
                    {letters[oIdx] || oIdx + 1}
                  </span>
                  <span className="text-sm sm:text-base font-medium">{opt}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="space-y-3 bg-[#F8FAFC] p-5 rounded-xl border border-slate-200">
            <label className="block text-xs font-bold text-[#0F294A]">
              Таны бодсон хариу {currentQ.unit ? `(Нэгж: ${currentQ.unit})` : ''}:
            </label>
            <div className="flex items-center gap-3 max-w-md">
              <input
                type="text"
                value={answers[currentQ.id] || ''}
                onChange={(e) =>
                  setAnswers((prev) => ({ ...prev, [currentQ.id]: e.target.value }))
                }
                placeholder="Тоон утга эсвэл хариултаа бичнэ үү..."
                className="flex-1 px-4 py-3 rounded-xl border border-slate-300 bg-white text-base font-semibold text-[#0F294A] focus:ring-2 focus:ring-[#1E3A8A] focus:outline-none"
              />
              {currentQ.unit && (
                <span className="px-3.5 py-3 rounded-xl bg-white border border-slate-200 text-sm font-bold text-slate-700">
                  {currentQ.unit}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              Санамж: Тоон хариултыг зөвхөн тоогоор бичнэ үү (жишээ нь: 137.2). Нарийвчлалын зөрүүг систем автоматаар тооцно.
            </p>
          </div>
        )}

        {/* Unanswered Warning Banner */}
        {showUnansweredWarning && unansweredCount > 0 && (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-amber-900">
              <strong>Анхаар:</strong> Танд хариулаагүй үлдсэн{' '}
              <strong>{unansweredCount}</strong> асуулт байна. Та эхлээд тэдгээрийг шалгах уу эсвэл шууд дуусгах уу?
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => {
                  const firstUnanswered = sessionQuestions.findIndex(
                    (q) =>
                      answers[q.id] === undefined ||
                      String(answers[q.id]).trim() === ''
                  );
                  if (firstUnanswered !== -1) setCurrentIdx(firstUnanswered);
                  setShowUnansweredWarning(false);
                }}
                className="px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-xs font-semibold text-amber-900"
              >
                Хариулаагүй рүү очих
              </button>
              <button
                onClick={handleGradeAndSubmit}
                className="px-3 py-1.5 rounded-lg bg-[#0F294A] text-white text-xs font-semibold"
              >
                Шууд дуусгах
              </button>
            </div>
          </div>
        )}

        {/* Bottom Navigation */}
        <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-4">
          <button
            onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
            disabled={currentIdx === 0}
            className="px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 inline-flex items-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Өмнөх</span>
          </button>

          <div className="flex items-center gap-3">
            {currentIdx < sessionQuestions.length - 1 && (
              <button
                onClick={() => setCurrentIdx((i) => i + 1)}
                className="px-5 py-2.5 rounded-xl bg-[#EFF6FF] hover:bg-blue-100 text-[#0F294A] text-sm font-semibold inline-flex items-center gap-2"
              >
                <span>Дараагийнх</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}

            <button
              onClick={() => {
                if (unansweredCount > 0 && !showUnansweredWarning) {
                  setShowUnansweredWarning(true);
                } else {
                  handleGradeAndSubmit();
                }
              }}
              className="px-5 py-2.5 rounded-xl bg-[#0F294A] hover:bg-[#1E3A8A] text-white text-sm font-bold inline-flex items-center gap-2 shadow-xs"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Хариултаа шалгах</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// PAGE 6: IMMEDIATE EXERCISE RESULTS & EXPLANATIONS PAGE
// ============================================================================
function ExerciseResultsPage({
  attempt,
  topic,
  questions,
  onRetry,
  onBackToTopics,
  onGoToDashboard
}) {
  if (!attempt || !topic) return null;

  const wrongCount = attempt.total_questions - attempt.correct_answers;
  const formatTime = (s) => `${Math.floor(s / 60)} мин ${s % 60} сек`;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Score Summary Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EFF6FF] text-[#1E3A8A] text-xs font-bold">
              <Award className="w-3.5 h-3.5" />
              <span>Үнэлгээний тайлан</span>
            </span>
            <h1 className="text-2xl font-extrabold text-[#0F294A]">{topic.title}</h1>
            <p className="text-xs text-slate-500">
              Зарцуулсан хугацаа: <strong>{formatTime(attempt.time_spent)}</strong>
            </p>
          </div>

          <div className="flex items-center gap-4 bg-[#F8FAFC] px-6 py-4 rounded-2xl border border-slate-200">
            <div className="text-center">
              <span
                className={`block text-3xl sm:text-4xl font-extrabold ${
                  attempt.percentage >= 80
                    ? 'text-[#10B981]'
                    : attempt.percentage >= 50
                    ? 'text-[#1E3A8A]'
                    : 'text-[#EF4444]'
                }`}
              >
                {attempt.percentage}%
              </span>
              <span className="text-xs font-semibold text-slate-500">Нийт гүйцэтгэл</span>
            </div>
          </div>
        </div>

        {/* 4 Metric Boxes */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-4 rounded-xl bg-[#F8FAFC] border border-slate-200">
            <span className="text-xs text-slate-500 block">Нийт оноо</span>
            <strong className="text-lg font-extrabold text-[#0F294A]">
              {attempt.score} / {attempt.total_questions}
            </strong>
          </div>
          <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200">
            <span className="text-xs text-emerald-700 block">Зөв хариулсан</span>
            <strong className="text-lg font-extrabold text-[#10B981]">
              {attempt.correct_answers}
            </strong>
          </div>
          <div className="p-4 rounded-xl bg-red-50/70 border border-red-200">
            <span className="text-xs text-red-700 block">Буруу / Дутуу</span>
            <strong className="text-lg font-extrabold text-[#EF4444]">{wrongCount}</strong>
          </div>
          <div className="p-4 rounded-xl bg-[#EFF6FF] border border-blue-200">
            <span className="text-xs text-[#1E3A8A] block">Төлөв</span>
            <strong className="text-sm font-extrabold text-[#0F294A]">
              {attempt.needs_manual_review ? 'Багш хянана' : 'Хадгалагдсан'}
            </strong>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <button
            onClick={onBackToTopics}
            className="px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Сэдвүүд рүү буцах</span>
          </button>

          <div className="flex flex-wrap gap-3">
            <button
              onClick={onRetry}
              className="px-4 py-2.5 rounded-xl bg-[#EFF6FF] hover:bg-blue-100 text-[#0F294A] text-sm font-semibold inline-flex items-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Дахин ажиллах</span>
            </button>
            <button
              onClick={onGoToDashboard}
              className="px-4 py-2.5 rounded-xl bg-[#0F294A] hover:bg-[#1E3A8A] text-white text-sm font-semibold inline-flex items-center gap-2"
            >
              <LayoutDashboard className="w-4 h-4" />
              <span>Миний ахиц харах</span>
            </button>
          </div>
        </div>
      </div>

      {/* Detailed Question-by-Question Breakdown */}
      <div className="space-y-4">
        <h2 className="text-lg font-extrabold text-[#0F294A]">
          Асуулт бүрийн хариулт ба Тайлбар
        </h2>

        {attempt.answers.map((ans, idx) => {
          const q = questions.find((item) => item.id === ans.question_id);
          if (!q) return null;
          const letters = ['A', 'B', 'C', 'D'];

          const displaySubmitted =
            q.question_type === 'mcq'
              ? ans.submitted_answer !== ''
                ? `${letters[Number(ans.submitted_answer)]}. ${
                    q.options?.[Number(ans.submitted_answer)] || ''
                  }`
                : 'Хариулаагүй'
              : ans.submitted_answer !== ''
              ? `${ans.submitted_answer} ${q.unit || ''}`
              : 'Хариулаагүй';

          const displayCorrect =
            q.question_type === 'mcq'
              ? `${letters[Number(q.correct_answer)]}. ${
                  q.options?.[Number(q.correct_answer)] || ''
                }`
              : `${q.correct_answer} ${q.unit || ''}`;

          return (
            <div
              key={ans.question_id}
              className={`bg-white rounded-2xl border-2 p-6 space-y-4 ${
                ans.is_correct
                  ? 'border-emerald-200'
                  : ans.manual_pending
                  ? 'border-amber-200'
                  : 'border-red-200'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold ${
                      ans.is_correct
                        ? 'bg-emerald-50 text-[#10B981]'
                        : ans.manual_pending
                        ? 'bg-amber-50 text-amber-700'
                        : 'bg-red-50 text-[#EF4444]'
                    }`}
                  >
                    {ans.is_correct ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" /> Зөв
                      </>
                    ) : ans.manual_pending ? (
                      <>
                        <Clock className="w-3.5 h-3.5" /> Багшийн үнэлгээ хүлээж буй
                      </>
                    ) : (
                      <>
                        <XCircle className="w-3.5 h-3.5" /> Буруу
                      </>
                    )}
                  </span>
                  <h3 className="text-base font-bold text-[#0F294A] pt-1">
                    {idx + 1}. {q.question_text}
                  </h3>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div
                  className={`p-3.5 rounded-xl border ${
                    ans.is_correct
                      ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                      : 'bg-red-50/70 border-red-200 text-red-900'
                  }`}
                >
                  <span className="block text-[11px] font-bold uppercase opacity-75">
                    Таны хариулт:
                  </span>
                  <span className="font-semibold">{displaySubmitted}</span>
                </div>

                <div className="p-3.5 rounded-xl border bg-emerald-50/70 border-emerald-200 text-emerald-900">
                  <span className="block text-[11px] font-bold uppercase opacity-75">
                    Зөв хариулт:
                  </span>
                  <span className="font-semibold">{displayCorrect}</span>
                </div>
              </div>

              {/* Explanation */}
              <div className="p-4 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs sm:text-sm text-slate-700 leading-relaxed">
                <strong className="text-[#0F294A]">Бодолт ба Тайлбар: </strong>
                {q.explanation}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ============================================================================
// PAGE 7: STUDENT DASHBOARD ("МИНИЙ СУРАЛЦАХ САМБАР" - 100% REAL DATA)
// ============================================================================
function StudentDashboardPage({ currentUser, topics, attempts, onPracticeTopic }) {
  // Relevant topics for this student
  const studentTopics = useMemo(
    () =>
      topics.filter(
        (t) =>
          t.is_active &&
          (currentUser.allow_all_curricula ||
            (t.curriculum_type === currentUser.curriculum_type &&
              t.grade_or_level === currentUser.grade_or_level))
      ),
    [topics, currentUser]
  );

  // Real statistics calculation
  const stats = useMemo(() => {
    const mcqAttempts = attempts.filter((a) => a.exercise_type === 'mcq');
    const probAttempts = attempts.filter((a) => a.exercise_type === 'problem');

    const totalTests = mcqAttempts.length;
    const totalProblems = probAttempts.reduce(
      (sum, a) => sum + a.correct_answers,
      0
    );

    const avgScore =
      attempts.length > 0
        ? Math.round(
            attempts.reduce((sum, a) => sum + a.percentage, 0) / attempts.length
          )
        : 0;

    const highestScore =
      attempts.length > 0 ? Math.max(...attempts.map((a) => a.percentage)) : 0;

    const totalQ = attempts.reduce((s, a) => s + a.total_questions, 0);
    const totalCorrect = attempts.reduce((s, a) => s + a.correct_answers, 0);
    const accuracy = totalQ > 0 ? Math.round((totalCorrect / totalQ) * 100) : 0;

    return { totalTests, totalProblems, avgScore, highestScore, accuracy };
  }, [attempts]);

  // Topic-by-topic progress & weak topic detection
  const topicAnalytics = useMemo(() => {
    return studentTopics.map((topic) => {
      const tAttempts = attempts.filter((a) => a.topic_id === topic.id);
      const best =
        tAttempts.length > 0
          ? Math.max(...tAttempts.map((a) => a.percentage))
          : null;
      const avg =
        tAttempts.length > 0
          ? Math.round(
              tAttempts.reduce((s, a) => s + a.percentage, 0) / tAttempts.length
            )
          : null;
      return {
        topic,
        attemptsCount: tAttempts.length,
        bestScore: best,
        avgScore: avg,
        isCompleted: tAttempts.length > 0
      };
    });
  }, [studentTopics, attempts]);

  const completedTopicsCount = topicAnalytics.filter((t) => t.isCompleted).length;
  const weakTopics = topicAnalytics.filter(
    (t) => t.avgScore !== null && t.avgScore < 70
  );

  // Weekly Activity (Last 7 days)
  const weeklyActivity = useMemo(() => {
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      const count = attempts.filter((a) =>
        a.completed_at.startsWith(dateStr)
      ).length;
      days.push({
        label: d.toLocaleDateString('mn-MN', { weekday: 'short' }),
        count
      });
    }
    return days;
  }, [attempts]);

  // Dynamic Achievement Badges
  const achievements = [
    {
      id: 'first_test',
      title: 'Анхны алхам',
      desc: 'Анхны тестээ амжилттай дуусгасан',
      unlocked: attempts.length >= 1
    },
    {
      id: 'ten_tests',
      title: 'Тууштай судлаач',
      desc: '10 удаагийн дасгал гүйцэтгэсэн',
      unlocked: attempts.length >= 10
    },
    {
      id: 'eighty_avg',
      title: 'Өндөр гүйцэтгэл (80%+)',
      desc: 'Дундаж оноо 80% болон түүнээс дээш',
      unlocked: attempts.length > 0 && stats.avgScore >= 80
    },
    {
      id: 'hundred_topics',
      title: 'Хөтөлбөр эзэмшигч',
      desc: 'Ангийнхаа бүх сэдвийг судалсан',
      unlocked:
        studentTopics.length > 0 && completedTopicsCount === studentTopics.length
    }
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header & Student Profile Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-extrabold text-[#0F294A]">
            Миний суралцах самбар
          </h1>
          <p className="text-sm text-slate-600">
            Сурагч: <strong className="text-[#0F294A]">{currentUser.full_name}</strong> •{' '}
            {currentUser.curriculum_type === 'international'
              ? 'Олон улсын хөтөлбөр'
              : 'Үндэсний хөтөлбөр'}{' '}
            ({currentUser.grade_or_level})
          </p>
        </div>
        <div className="text-xs text-slate-500 bg-[#F8FAFC] px-4 py-2.5 rounded-xl border border-slate-200">
          Бүртгүүлсэн огноо:{' '}
          <strong className="text-slate-700">
            {new Date(currentUser.created_at).toLocaleDateString('mn-MN')}
          </strong>
        </div>
      </div>

      {/* 5 Learning Statistics Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200">
          <span className="text-xs font-medium text-slate-500">Гүйцэтгэсэн тест</span>
          <p className="text-2xl font-extrabold text-[#0F294A] mt-1">{stats.totalTests}</p>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200">
          <span className="text-xs font-medium text-slate-500">Бодсон бодлого</span>
          <p className="text-2xl font-extrabold text-[#0F294A] mt-1">{stats.totalProblems}</p>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200">
          <span className="text-xs font-medium text-slate-500">Дундаж оноо</span>
          <p className="text-2xl font-extrabold text-[#1E3A8A] mt-1">{stats.avgScore}%</p>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200">
          <span className="text-xs font-medium text-slate-500">Хамгийн өндөр</span>
          <p className="text-2xl font-extrabold text-[#10B981] mt-1">{stats.highestScore}%</p>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200 col-span-2 sm:col-span-1">
          <span className="text-xs font-medium text-slate-500">Нийт оновч</span>
          <p className="text-2xl font-extrabold text-[#0F294A] mt-1">{stats.accuracy}%</p>
        </div>
      </div>

      {/* Progress Visualization Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Topic Progress Bars */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold text-[#0F294A]">
              Сэдэв тус бүрийн ахиц
            </h2>
            <span className="text-xs font-semibold text-slate-500">
              Судалсан: {completedTopicsCount} / {studentTopics.length} сэдэв
            </span>
          </div>

          {topicAnalytics.length === 0 ? (
            <p className="text-sm text-slate-500">Сэдэв олдсонгүй.</p>
          ) : (
            <div className="space-y-4">
              {topicAnalytics.map(({ topic, bestScore, attemptsCount }) => (
                <div key={topic.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-800 truncate pr-2">
                      {topic.title}
                    </span>
                    <span className="font-semibold text-slate-600 shrink-0">
                      {bestScore !== null
                        ? `${bestScore}% (${attemptsCount} удаа)`
                        : 'Оролдлого байхгүй'}
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        bestScore === null
                          ? 'w-0'
                          : bestScore >= 80
                          ? 'bg-[#10B981]'
                          : bestScore >= 50
                          ? 'bg-[#1E3A8A]'
                          : 'bg-[#EF4444]'
                      }`}
                      style={{ width: `${bestScore || 0}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Weekly Activity & Scores Over Time */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <h2 className="text-base font-extrabold text-[#0F294A]">
              Сүүлийн 7 хоногийн идэвх
            </h2>
            <div className="grid grid-cols-7 gap-2 items-end h-32 pt-4">
              {weeklyActivity.map((d, idx) => {
                const maxVal = Math.max(1, ...weeklyActivity.map((x) => x.count));
                const heightPct = Math.round((d.count / maxVal) * 100);
                return (
                  <div key={idx} className="flex flex-col items-center gap-1.5 h-full justify-end">
                    <span className="text-[10px] font-bold text-slate-500">{d.count}</span>
                    <div className="w-full bg-slate-100 rounded-t-lg flex items-end h-20 overflow-hidden">
                      <div
                        className="w-full bg-[#1E3A8A] rounded-t-lg transition-all"
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                    <span className="text-[11px] font-medium text-slate-600">{d.label}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Weak Topic Identification */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
            <h2 className="text-base font-extrabold text-[#0F294A] flex items-center gap-2">
              <Target className="w-4 h-4 text-[#EF4444]" />
              <span>Дахин давтах шаардлагатай сэдвүүд</span>
            </h2>
            {weakTopics.length === 0 ? (
              <p className="text-xs text-slate-500 leading-relaxed">
                {attempts.length === 0
                  ? 'Та дасгал ажиллаж эхэлмэгц сул сэдвүүд энд автоматаар харагдана.'
                  : 'Одоогоор 70%-иас доош оноотой сул сэдэв байхгүй байна. Сайн байна!'}
              </p>
            ) : (
              <div className="space-y-2.5">
                {weakTopics.map(({ topic, avgScore }) => (
                  <div
                    key={topic.id}
                    className="p-3 rounded-xl bg-red-50/60 border border-red-200 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 truncate">
                        {topic.title}
                      </p>
                      <p className="text-[11px] text-[#EF4444] font-semibold">
                        Дундаж гүйцэтгэл: {avgScore}%
                      </p>
                    </div>
                    <button
                      onClick={() => onPracticeTopic(topic)}
                      className="px-3 py-1.5 rounded-lg bg-[#0F294A] text-white text-xs font-semibold shrink-0"
                    >
                      Давтах
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Achievements & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Achievement Badges */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <h2 className="text-base font-extrabold text-[#0F294A]">Амжилтын тэмдэгүүд</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {achievements.map((ach) => (
              <div
                key={ach.id}
                className={`p-3.5 rounded-xl border transition-all ${
                  ach.unlocked
                    ? 'bg-[#EFF6FF] border-blue-200'
                    : 'bg-[#F8FAFC] border-slate-200 opacity-55'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Award
                    className={`w-5 h-5 ${
                      ach.unlocked ? 'text-[#1E3A8A]' : 'text-slate-400'
                    }`}
                  />
                  <span className="text-xs font-extrabold text-[#0F294A]">
                    {ach.title}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 mt-1">{ach.desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Activity Log */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <h2 className="text-base font-extrabold text-[#0F294A]">Сүүлийн үйл ажиллагаа</h2>
          {attempts.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              Та одоогоор тест эсвэл бодлого ажиллаагүй байна.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {attempts.slice(0, 6).map((att) => {
                const t = topics.find((item) => item.id === att.topic_id);
                return (
                  <div
                    key={att.id}
                    className="py-3 flex items-center justify-between gap-3 text-xs sm:text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-slate-800 truncate">
                        {t?.title || 'Сэдэв'}
                      </p>
                      <p className="text-xs text-slate-500">
                        {att.exercise_type === 'mcq' ? 'Тест' : 'Бодлого'} •{' '}
                        {new Date(att.completed_at).toLocaleDateString('mn-MN')} •{' '}
                        {att.time_spent} сек
                      </p>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-lg text-xs font-extrabold shrink-0 ${
                        att.percentage >= 80
                          ? 'bg-emerald-50 text-[#10B981]'
                          : att.percentage >= 50
                          ? 'bg-[#EFF6FF] text-[#1E3A8A]'
                          : 'bg-red-50 text-[#EF4444]'
                      }`}
                    >
                      {att.score}/{att.total_questions} ({att.percentage}%)
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// PAGE 8: STUDENT PROFILE PAGE
// ============================================================================
function StudentProfilePage({ currentUser, setUsers, showToast }) {
  const [fullName, setFullName] = useState(currentUser.full_name);
  const [className, setClassName] = useState(currentUser.class_name || '');

  const handleSave = (e) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    setUsers((prev) =>
      prev.map((u) =>
        u.id === currentUser.id
          ? { ...u, full_name: fullName.trim(), class_name: className.trim() }
          : u
      )
    );
    showToast('Профайлын мэдээлэл шинэчлэгдлээ.');
  };

  return (
    <div className="max-w-2xl mx-auto px-4 py-10">
      <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold text-[#0F294A]">Миний профайл</h1>
          <p className="text-xs text-slate-500 mt-1">
            Хөтөлбөр болон ангийн өөрчлөлтийг зөвхөн системийн администратор хийнэ.
          </p>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Овог, Нэр
            </label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Имэйл хаяг
              </label>
              <input
                type="text"
                disabled
                value={currentUser.email}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-[#F8FAFC] text-sm text-slate-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Бүлэг
              </label>
              <input
                type="text"
                value={className}
                onChange={(e) => setClassName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Хөтөлбөр
              </label>
              <input
                type="text"
                disabled
                value={
                  currentUser.curriculum_type === 'international'
                    ? 'Олон улсын хөтөлбөр'
                    : 'Үндэсний хөтөлбөр'
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-[#F8FAFC] text-sm text-slate-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Анги / Түвшин
              </label>
              <input
                type="text"
                disabled
                value={currentUser.grade_or_level}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-[#F8FAFC] text-sm text-slate-500"
              />
            </div>
          </div>

          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-[#0F294A] hover:bg-[#1E3A8A] text-white text-sm font-semibold"
          >
            Хадгалах
          </button>
        </form>
      </div>
    </div>
  );
}

// ============================================================================
// PAGE 9: ADMINISTRATOR PANEL (ONLY FOR bymba.ts1@gmail.com)
// ============================================================================
function AdminPanelPage({
  users,
  setUsers,
  topics,
  setTopics,
  questions,
  setQuestions,
  attempts,
  setAttempts,
  showToast,
  setConfirmModal
}) {
  // Tabs: 'analytics' | 'students' | 'topics' | 'questions' | 'results' | 'materials_sql'
  const [activeTab, setActiveTab] = useState('analytics');

  const students = useMemo(
    () => users.filter((u) => u.role === 'student'),
    [users]
  );

  const navTabs = [
    { id: 'analytics', label: 'A. Хяналтын самбар', icon: LayoutDashboard },
    { id: 'students', label: 'B. Сурагчид', icon: Users },
    { id: 'topics', label: 'C. Хөтөлбөр ба Сэдэв', icon: Layers },
    { id: 'questions', label: 'D. Асуултын сан', icon: HelpCircle },
    { id: 'results', label: 'E. Үр дүнгийн удирдлага', icon: FileSpreadsheet },
    { id: 'materials_sql', label: 'F. Материал ба Supabase SQL', icon: Database }
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Admin Header */}
      <div className="bg-[#0F294A] text-white rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 text-xs font-semibold mb-1">
            <Shield className="w-3.5 h-3.5" />
            <span>Эрх бүхий администратор: {AUTHORIZED_ADMIN_EMAIL}</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold">
            PHYSICS LEARNING — Удирдлагын систем
          </h1>
        </div>
        <div className="text-xs text-blue-100">
          Нийт сэдэв: <strong>{topics.length}</strong> • Нийт асуулт:{' '}
          <strong>{questions.length}</strong>
        </div>
      </div>

      {/* Admin Sub-Navigation */}
      <div className="flex flex-wrap gap-2 bg-[#F8FAFC] p-1.5 rounded-2xl border border-slate-200">
        {navTabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-2 transition-all ${
                isActive
                  ? 'bg-[#0F294A] text-white shadow-xs'
                  : 'text-slate-600 hover:text-[#0F294A] hover:bg-white'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB A: ANALYTICS DASHBOARD */}
      {activeTab === 'analytics' && (
        <AdminAnalyticsTab
          students={students}
          attempts={attempts}
          topics={topics}
        />
      )}

      {/* TAB B: STUDENT MANAGEMENT */}
      {activeTab === 'students' && (
        <AdminStudentsTab
          students={students}
          setUsers={setUsers}
          attempts={attempts}
          topics={topics}
          showToast={showToast}
          setConfirmModal={setConfirmModal}
        />
      )}

      {/* TAB C: CURRICULUM & TOPIC MANAGEMENT */}
      {activeTab === 'topics' && (
        <AdminTopicsTab
          topics={topics}
          setTopics={setTopics}
          questions={questions}
          showToast={showToast}
          setConfirmModal={setConfirmModal}
        />
      )}

      {/* TAB D: QUESTION BANK MANAGEMENT */}
      {activeTab === 'questions' && (
        <AdminQuestionsTab
          topics={topics}
          questions={questions}
          setQuestions={setQuestions}
          showToast={showToast}
          setConfirmModal={setConfirmModal}
        />
      )}

      {/* TAB E: RESULTS MANAGEMENT & CSV EXPORT */}
      {activeTab === 'results' && (
        <AdminResultsTab
          attempts={attempts}
          setAttempts={setAttempts}
          students={students}
          topics={topics}
          questions={questions}
          showToast={showToast}
        />
      )}

      {/* TAB F: LEARNING MATERIALS & SUPABASE SETUP */}
      {activeTab === 'materials_sql' && (
        <AdminMaterialsAndSqlTab
          topics={topics}
          setTopics={setTopics}
          showToast={showToast}
        />
      )}
    </div>
  );
}

// --- ADMIN TAB A: ANALYTICS ---
function AdminAnalyticsTab({ students, attempts, topics }) {
  const activeStudents = students.filter((s) => s.is_active).length;
  const avgScore =
    attempts.length > 0
      ? Math.round(
          attempts.reduce((sum, a) => sum + a.percentage, 0) / attempts.length
        )
      : 0;

  const intlCount = students.filter(
    (s) => s.curriculum_type === 'international'
  ).length;
  const natCount = students.filter(
    (s) => s.curriculum_type === 'national'
  ).length;

  const gradeCounts = [...INTERNATIONAL_LEVELS, ...NATIONAL_GRADES].map(
    (lvl) => ({
      level: lvl,
      count: students.filter((s) => s.grade_or_level === lvl).length
    })
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200">
          <span className="text-xs text-slate-500">Бүртгэлтэй сурагчид</span>
          <p className="text-3xl font-extrabold text-[#0F294A] mt-1">
            {students.length}
          </p>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200">
          <span className="text-xs text-slate-500">Идэвхтэй сурагчид</span>
          <p className="text-3xl font-extrabold text-[#10B981] mt-1">
            {activeStudents}
          </p>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200">
          <span className="text-xs text-slate-500">Өгсөн нийт шалгалт</span>
          <p className="text-3xl font-extrabold text-[#1E3A8A] mt-1">
            {attempts.length}
          </p>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200">
          <span className="text-xs text-slate-500">Сурагчдын дундаж оноо</span>
          <p className="text-3xl font-extrabold text-[#0F294A] mt-1">{avgScore}%</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4">
          <h3 className="text-base font-extrabold text-[#0F294A]">
            Хөтөлбөрийн тархалт
          </h3>
          <div className="space-y-3 text-sm">
            <div className="flex justify-between items-center p-3 rounded-xl bg-[#F8FAFC]">
              <span>Үндэсний хөтөлбөр (6–12-р анги)</span>
              <strong className="text-[#0F294A]">{natCount} сурагч</strong>
            </div>
            <div className="flex justify-between items-center p-3 rounded-xl bg-[#F8FAFC]">
              <span>Олон улсын хөтөлбөр (Cambridge)</span>
              <strong className="text-[#1E3A8A]">{intlCount} сурагч</strong>
            </div>
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4">
          <h3 className="text-base font-extrabold text-[#0F294A]">
            Анги ба Түвшний тархалт
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
            {gradeCounts.map((g) => (
              <div
                key={g.level}
                className="p-2.5 rounded-xl bg-[#F8FAFC] border border-slate-100 flex justify-between"
              >
                <span className="truncate pr-1 text-slate-600">{g.level}</span>
                <strong className="text-[#0F294A]">{g.count}</strong>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// --- ADMIN TAB B: STUDENT MANAGEMENT ---
function AdminStudentsTab({
  students,
  setUsers,
  attempts,
  topics,
  showToast,
  setConfirmModal
}) {
  const [search, setSearch] = useState('');
  const [filterCurr, setFilterCurr] = useState('all');
  const [filterGrade, setFilterGrade] = useState('all');

  // Add Student Modal
  const [showAdd, setShowAdd] = useState(false);
  const [sName, setSName] = useState('');
  const [sEmail, setSEmail] = useState('');
  const [sPassword, setSPassword] = useState('');
  const [sCurr, setSCurr] = useState('national');
  const [sGrade, setSGrade] = useState('10-р анги');
  const [sClass, setSClass] = useState('');

  // Edit / View Student Modal
  const [editingStudent, setEditingStudent] = useState(null);
  const [viewingProgressStudent, setViewingProgressStudent] = useState(null);
  const [resetPwdStudent, setResetPwdStudent] = useState(null);
  const [newResetPwd, setNewResetPwd] = useState('');

  const filtered = students.filter((s) => {
    const matchSearch =
      s.full_name.toLowerCase().includes(search.toLowerCase()) ||
      s.email.toLowerCase().includes(search.toLowerCase());
    const matchCurr = filterCurr === 'all' || s.curriculum_type === filterCurr;
    const matchGrade = filterGrade === 'all' || s.grade_or_level === filterGrade;
    return matchSearch && matchCurr && matchGrade;
  });

  const handleCreateStudent = (e) => {
    e.preventDefault();
    const cleanEmail = sEmail.trim().toLowerCase();
    if (!sName.trim() || !cleanEmail || sPassword.length < 6) {
      showToast('Нэр, имэйл болон 6-аас дээш тэмдэгттэй нууц үг оруулна уу.', 'error');
      return;
    }
    const created = {
      id: `usr-${Date.now()}`,
      full_name: sName.trim(),
      email: cleanEmail,
      password_hash: simpleHash(sPassword),
      curriculum_type: sCurr,
      grade_or_level: sGrade,
      class_name: sClass.trim(),
      role: 'student',
      allow_all_curricula: false,
      is_active: true,
      created_at: new Date().toISOString()
    };
    setUsers((prev) => [...prev, created]);
    setShowAdd(false);
    setSName('');
    setSEmail('');
    setSPassword('');
    showToast('Шинэ сурагч амжилттай бүртгэгдлээ.');
  };

  const handleSaveEdit = (e) => {
    e.preventDefault();
    setUsers((prev) =>
      prev.map((u) => (u.id === editingStudent.id ? editingStudent : u))
    );
    setEditingStudent(null);
    showToast('Сурагчийн мэдээлэл шинэчлэгдлээ.');
  };

  return (
    <div className="space-y-6">
      {/* Controls */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Сурагчийн нэр, имэйлээр хайх..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <select
            value={filterCurr}
            onChange={(e) => setFilterCurr(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-white"
          >
            <option value="all">Бүх хөтөлбөр</option>
            <option value="national">Үндэсний хөтөлбөр</option>
            <option value="international">Олон улсын (Cambridge)</option>
          </select>

          <select
            value={filterGrade}
            onChange={(e) => setFilterGrade(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-white"
          >
            <option value="all">Бүх анги / түвшин</option>
            {[...INTERNATIONAL_LEVELS, ...NATIONAL_GRADES].map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>

        <button
          onClick={() => setShowAdd(!showAdd)}
          className="px-4 py-2 rounded-xl bg-[#0F294A] hover:bg-[#1E3A8A] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 shrink-0"
        >
          <UserPlus className="w-4 h-4" />
          <span>Сурагч нэмэх</span>
        </button>
      </div>

      {/* Add Student Form */}
      {showAdd && (
        <form
          onSubmit={handleCreateStudent}
          className="bg-[#EFF6FF] border border-blue-200 rounded-2xl p-6 space-y-4"
        >
          <h3 className="text-base font-extrabold text-[#0F294A]">
            Шинэ сурагч гараар бүртгэх
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={sName}
              onChange={(e) => setSName(e.target.value)}
              placeholder="Овог, Нэр *"
              className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm"
            />
            <input
              type="email"
              required
              value={sEmail}
              onChange={(e) => setSEmail(e.target.value)}
              placeholder="Имэйл хаяг *"
              className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm"
            />
            <input
              type="text"
              required
              value={sPassword}
              onChange={(e) => setSPassword(e.target.value)}
              placeholder="Анхны нууц үг (6+ тэмдэгт) *"
              className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={sCurr}
              onChange={(e) => {
                setSCurr(e.target.value);
                setSGrade(
                  e.target.value === 'international'
                    ? INTERNATIONAL_LEVELS[0]
                    : '10-р анги'
                );
              }}
              className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm"
            >
              <option value="national">Үндэсний хөтөлбөр</option>
              <option value="international">Олон улсын хөтөлбөр</option>
            </select>
            <select
              value={sGrade}
              onChange={(e) => setSGrade(e.target.value)}
              className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm"
            >
              {(sCurr === 'international'
                ? INTERNATIONAL_LEVELS
                : NATIONAL_GRADES
              ).map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={sClass}
              onChange={(e) => setSClass(e.target.value)}
              placeholder="Бүлэг (Жнь: 10Б)"
              className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="px-4 py-2 rounded-xl bg-white border border-slate-300 text-xs font-semibold"
            >
              Болих
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#0F294A] text-white text-xs font-semibold"
            >
              Хадгалах
            </button>
          </div>
        </form>
      )}

      {/* Students Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Бүртгэлтэй сурагч олдсонгүй.
          </div>
        ) : (
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-slate-200 text-slate-600">
                <th className="p-4 font-bold">Сурагч</th>
                <th className="p-4 font-bold">Хөтөлбөр / Анги</th>
                <th className="p-4 font-bold">Төлөв</th>
                <th className="p-4 font-bold">Шалгалт</th>
                <th className="p-4 font-bold text-right">Үйлдэл</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((st) => {
                const stAttempts = attempts.filter((a) => a.student_id === st.id);
                return (
                  <tr key={st.id} className="hover:bg-slate-50/70">
                    <td className="p-4">
                      <p className="font-bold text-[#0F294A]">{st.full_name}</p>
                      <p className="text-xs text-slate-500">{st.email}</p>
                    </td>
                    <td className="p-4">
                      <span className="block font-semibold text-slate-800">
                        {st.grade_or_level} {st.class_name ? `(${st.class_name})` : ''}
                      </span>
                      <span className="text-xs text-slate-500">
                        {st.curriculum_type === 'international'
                          ? 'Олон улсын'
                          : 'Үндэсний'}
                        {st.allow_all_curricula && ' • Бүх эрх нээлттэй'}
                      </span>
                    </td>
                    <td className="p-4">
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                          st.is_active
                            ? 'bg-emerald-50 text-[#10B981]'
                            : 'bg-red-50 text-[#EF4444]'
                        }`}
                      >
                        {st.is_active ? 'Идэвхтэй' : 'Идэвхгүй'}
                      </span>
                    </td>
                    <td className="p-4 font-semibold text-slate-700">
                      {stAttempts.length} удаа
                    </td>
                    <td className="p-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => setViewingProgressStudent(st)}
                          title="Ахиц харах"
                          className="p-2 text-slate-500 hover:text-[#1E3A8A] rounded-lg hover:bg-blue-50"
                        >
                          <TrendingUp className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setEditingStudent({ ...st })}
                          title="Засах"
                          className="p-2 text-slate-500 hover:text-[#0F294A] rounded-lg hover:bg-slate-100"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => {
                            setResetPwdStudent(st);
                            setNewResetPwd('');
                          }}
                          title="Нууц үг шинэчлэх"
                          className="p-2 text-slate-500 hover:text-amber-600 rounded-lg hover:bg-amber-50"
                        >
                          <KeyRound className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() =>
                            setConfirmModal({
                              title: 'Сурагчийн бүртгэлийг устгах уу?',
                              message: `"${st.full_name}" сурагчийн бүх мэдээлэл устах болно.`,
                              onConfirm: () => {
                                setUsers((prev) =>
                                  prev.filter((u) => u.id !== st.id)
                                );
                                showToast('Сурагчийн бүртгэл устгагдлаа.', 'info');
                              }
                            })
                          }
                          title="Устгах"
                          className="p-2 text-slate-500 hover:text-[#EF4444] rounded-lg hover:bg-red-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Edit Student Modal */}
      {editingStudent && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEdit}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-lg font-extrabold text-[#0F294A]">
              Сурагчийн мэдээлэл засах
            </h3>
            <input
              type="text"
              value={editingStudent.full_name}
              onChange={(e) =>
                setEditingStudent({ ...editingStudent, full_name: e.target.value })
              }
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <select
              value={editingStudent.curriculum_type}
              onChange={(e) =>
                setEditingStudent({
                  ...editingStudent,
                  curriculum_type: e.target.value,
                  grade_or_level:
                    e.target.value === 'international'
                      ? INTERNATIONAL_LEVELS[0]
                      : '10-р анги'
                })
              }
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
            >
              <option value="national">Үндэсний хөтөлбөр</option>
              <option value="international">Олон улсын хөтөлбөр</option>
            </select>
            <select
              value={editingStudent.grade_or_level}
              onChange={(e) =>
                setEditingStudent({
                  ...editingStudent,
                  grade_or_level: e.target.value
                })
              }
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
            >
              {(editingStudent.curriculum_type === 'international'
                ? INTERNATIONAL_LEVELS
                : NATIONAL_GRADES
              ).map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>

            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={editingStudent.allow_all_curricula || false}
                onChange={(e) =>
                  setEditingStudent({
                    ...editingStudent,
                    allow_all_curricula: e.target.checked
                  })
                }
              />
              <span>Бусад анги, хөтөлбөрт хандах тусгай зөвшөөрөл олгох</span>
            </label>

            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={editingStudent.is_active}
                onChange={(e) =>
                  setEditingStudent({
                    ...editingStudent,
                    is_active: e.target.checked
                  })
                }
              />
              <span>Бүртгэл идэвхтэй эсэх</span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingStudent(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
              >
                Болих
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#0F294A] text-white text-xs font-semibold"
              >
                Хадгалах
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Reset Student Password Modal */}
      {resetPwdStudent && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 space-y-4 shadow-xl">
            <h3 className="text-base font-extrabold text-[#0F294A]">
              Нууц үг шинэчлэх: {resetPwdStudent.full_name}
            </h3>
            <input
              type="text"
              value={newResetPwd}
              onChange={(e) => setNewResetPwd(e.target.value)}
              placeholder="Шинэ нууц үг (6+ тэмдэгт)"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setResetPwdStudent(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
              >
                Болих
              </button>
              <button
                onClick={() => {
                  if (newResetPwd.length < 6) {
                    showToast('Нууц үг 6-аас дээш тэмдэгт байна.', 'error');
                    return;
                  }
                  setUsers((prev) =>
                    prev.map((u) =>
                      u.id === resetPwdStudent.id
                        ? { ...u, password_hash: simpleHash(newResetPwd) }
                        : u
                    )
                  );
                  setResetPwdStudent(null);
                  showToast('Сурагчийн нууц үг шинэчлэгдлээ.');
                }}
                className="px-4 py-2 rounded-xl bg-[#0F294A] text-white text-xs font-semibold"
              >
                Шинэчлэх
              </button>
            </div>
          </div>
        </div>
      )}

      {/* View Individual Student Progress Modal */}
      {viewingProgressStudent && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-extrabold text-[#0F294A]">
                Ахицын тайлан: {viewingProgressStudent.full_name}
              </h3>
              <button
                onClick={() => setViewingProgressStudent(null)}
                className="text-slate-400 hover:text-slate-700 font-bold"
              >
                ✕
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
              {attempts.filter((a) => a.student_id === viewingProgressStudent.id)
                .length === 0 ? (
                <p className="text-sm text-slate-500 py-6 text-center">
                  Энэ сурагч хараахан дасгал ажиллаагүй байна.
                </p>
              ) : (
                attempts
                  .filter((a) => a.student_id === viewingProgressStudent.id)
                  .map((att) => (
                    <div
                      key={att.id}
                      className="py-2.5 flex justify-between items-center text-xs"
                    >
                      <div>
                        <p className="font-bold text-slate-800">
                          {topics.find((t) => t.id === att.topic_id)?.title}
                        </p>
                        <p className="text-slate-500">
                          {new Date(att.completed_at).toLocaleDateString('mn-MN')}
                        </p>
                      </div>
                      <span className="font-extrabold text-[#1E3A8A]">
                        {att.score}/{att.total_questions} ({att.percentage}%)
                      </span>
                    </div>
                  ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// --- ADMIN TAB C: CURRICULUM & TOPIC MANAGEMENT ---
function AdminTopicsTab({
  topics,
  setTopics,
  questions,
  showToast,
  setConfirmModal
}) {
  const [filterCurr, setFilterCurr] = useState('national');
  const [filterGrade, setFilterGrade] = useState('10-р анги');

  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');

  const levelOptions =
    filterCurr === 'international' ? INTERNATIONAL_LEVELS : NATIONAL_GRADES;

  const visibleTopics = useMemo(
    () =>
      topics
        .filter(
          (t) =>
            t.curriculum_type === filterCurr && t.grade_or_level === filterGrade
        )
        .sort((a, b) => a.order_index - b.order_index),
    [topics, filterCurr, filterGrade]
  );

  const handleAddTopic = (e) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const created = {
      id: `top-${Date.now()}`,
      curriculum_type: filterCurr,
      grade_or_level: filterGrade,
      title: newTitle.trim(),
      description: newDesc.trim() || 'Физикийн сургалтын хөтөлбөрийн сэдэв.',
      order_index: visibleTopics.length + 1,
      is_active: true,
      materials: []
    };
    setTopics((prev) => [...prev, created]);
    setNewTitle('');
    setNewDesc('');
    showToast('Шинэ сэдэв амжилттай нэмэгдлээ.');
  };

  const moveOrder = (topicId, direction) => {
    const idx = visibleTopics.findIndex((t) => t.id === topicId);
    const swapIdx = idx + direction;
    if (swapIdx < 0 || swapIdx >= visibleTopics.length) return;

    const current = visibleTopics[idx];
    const target = visibleTopics[swapIdx];

    setTopics((prev) =>
      prev.map((t) => {
        if (t.id === current.id) return { ...t, order_index: target.order_index };
        if (t.id === target.id) return { ...t, order_index: current.order_index };
        return t;
      })
    );
  };

  return (
    <div className="space-y-6">
      {/* Selector Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 flex flex-wrap items-center gap-3">
        <select
          value={filterCurr}
          onChange={(e) => {
            setFilterCurr(e.target.value);
            setFilterGrade(
              e.target.value === 'international'
                ? INTERNATIONAL_LEVELS[0]
                : '10-р анги'
            );
          }}
          className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-semibold bg-white"
        >
          <option value="national">Үндэсний хөтөлбөр (6–12-р анги)</option>
          <option value="international">Олон улсын хөтөлбөр (Cambridge)</option>
        </select>

        <select
          value={filterGrade}
          onChange={(e) => setFilterGrade(e.target.value)}
          className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-semibold bg-white"
        >
          {levelOptions.map((lvl) => (
            <option key={lvl} value={lvl}>
              {lvl}
            </option>
          ))}
        </select>
      </div>

      {/* Add Topic Form */}
      <form
        onSubmit={handleAddTopic}
        className="bg-[#F8FAFC] p-5 rounded-2xl border border-slate-200 flex flex-col sm:flex-row gap-3"
      >
        <input
          type="text"
          required
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          placeholder="Шинэ сэдвийн гарчиг..."
          className="sm:w-1/3 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm"
        />
        <input
          type="text"
          value={newDesc}
          onChange={(e) => setNewDesc(e.target.value)}
          placeholder="Сэдвийн товч тайлбар..."
          className="flex-1 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm"
        />
        <button
          type="submit"
          className="px-5 py-2 rounded-xl bg-[#0F294A] hover:bg-[#1E3A8A] text-white text-sm font-semibold shrink-0"
        >
          + Сэдэв нэмэх
        </button>
      </form>

      {/* Topic List */}
      <div className="space-y-3">
        {visibleTopics.map((t, idx) => {
          const qCount = questions.filter((q) => q.topic_id === t.id).length;
          return (
            <div
              key={t.id}
              className="bg-white p-4 rounded-2xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-extrabold text-[#1E3A8A]">
                    #{idx + 1}
                  </span>
                  <h4 className="font-bold text-[#0F294A] text-sm sm:text-base">
                    {t.title}
                  </h4>
                  <span
                    className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                      t.is_active
                        ? 'bg-emerald-50 text-[#10B981]'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {t.is_active ? 'Идэвхтэй' : 'Идэвхгүй'}
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  {t.description} • <strong>{qCount} асуулттай</strong>
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => moveOrder(t.id, -1)}
                  disabled={idx === 0}
                  className="p-2 rounded-lg border border-slate-200 text-slate-600 disabled:opacity-30"
                  title="Дээш зөөх"
                >
                  <ArrowUp className="w-4 h-4" />
                </button>
                <button
                  onClick={() => moveOrder(t.id, 1)}
                  disabled={idx === visibleTopics.length - 1}
                  className="p-2 rounded-lg border border-slate-200 text-slate-600 disabled:opacity-30"
                  title="Доош зөөх"
                >
                  <ArrowDown className="w-4 h-4" />
                </button>
                <button
                  onClick={() =>
                    setTopics((prev) =>
                      prev.map((item) =>
                        item.id === t.id
                          ? { ...item, is_active: !item.is_active }
                          : item
                      )
                    )
                  }
                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {t.is_active ? 'Нуух' : 'Идэвхжүүлэх'}
                </button>
                <button
                  onClick={() =>
                    setConfirmModal({
                      title: 'Сэдвийг устгах уу?',
                      message: `"${t.title}" сэдвийг устгахад итгэлтэй байна уу?`,
                      onConfirm: () => {
                        setTopics((prev) => prev.filter((item) => item.id !== t.id));
                        showToast('Сэдэв устгагдлаа.', 'info');
                      }
                    })
                  }
                  className="p-2 rounded-lg text-slate-400 hover:text-[#EF4444]"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// --- ADMIN TAB D: QUESTION BANK MANAGEMENT & BULK CSV IMPORT ---
function AdminQuestionsTab({
  topics,
  questions,
  setQuestions,
  showToast,
  setConfirmModal
}) {
  const [selectedTopicId, setSelectedTopicId] = useState(topics[0]?.id || '');
  const [qType, setQType] = useState('mcq');
  const [qText, setQText] = useState('');
  const [formulaHint, setFormulaHint] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [options, setOptions] = useState(['', '', '', '']);
  const [correctAnswer, setCorrectAnswer] = useState('0');
  const [tolerance, setTolerance] = useState('0.05');
  const [unit, setUnit] = useState('');
  const [explanation, setExplanation] = useState('');

  const topicQuestions = questions.filter((q) => q.topic_id === selectedTopicId);

  const handleAddQuestion = (e) => {
    e.preventDefault();
    if (!selectedTopicId || !qText.trim() || !explanation.trim()) {
      showToast('Асуулт болон тайлбарыг заавал бөглөнө үү.', 'error');
      return;
    }

    if (qType === 'mcq' && options.some((o) => !o.trim())) {
      showToast('Тестийн 4 сонголтыг бүрэн бөглөнө үү.', 'error');
      return;
    }

    const newQ = {
      id: `q-${Date.now()}`,
      topic_id: selectedTopicId,
      question_type: qType,
      question_text: qText.trim(),
      formula_hint: formulaHint.trim(),
      image_url: imageUrl.trim(),
      options: qType === 'mcq' ? options.map((o) => o.trim()) : [],
      correct_answer: String(correctAnswer).trim(),
      explanation: explanation.trim(),
      numerical_tolerance: qType === 'problem' ? Number(tolerance) || 0 : 0,
      unit: qType === 'problem' ? unit.trim() : '',
      difficulty: 'Дунд',
      is_active: true
    };

    setQuestions((prev) => [newQ, ...prev]);
    setQText('');
    setFormulaHint('');
    setImageUrl('');
    setOptions(['', '', '', '']);
    setExplanation('');
    showToast('Асуулт санд амжилттай нэмэгдлээ.');
  };

  // CSV Bulk Import Handler
  // Expected CSV format: type,question_text,optA,optB,optC,optD,correct_answer,explanation,unit,tolerance
  const handleCsvImport = (e) => {
    const file = e.target.files?.[0];
    if (!file || !selectedTopicId) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = String(ev.target?.result || '');
      const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

      const imported = [];
      lines.forEach((line, idx) => {
        if (idx === 0 && line.toLowerCase().startsWith('type,')) return;
        const cols = line.split(',').map((c) => c.trim());
        if (cols.length >= 8) {
          const type = cols[0] === 'problem' ? 'problem' : 'mcq';
          imported.push({
            id: `q-csv-${Date.now()}-${idx}`,
            topic_id: selectedTopicId,
            question_type: type,
            question_text: cols[1],
            formula_hint: '',
            image_url: '',
            options: type === 'mcq' ? [cols[2], cols[3], cols[4], cols[5]] : [],
            correct_answer: cols[6],
            explanation: cols[7],
            unit: cols[8] || '',
            numerical_tolerance: cols[9] ? Number(cols[9]) : 0.05,
            difficulty: 'Дунд',
            is_active: true
          });
        }
      });

      if (imported.length > 0) {
        setQuestions((prev) => [...imported, ...prev]);
        showToast(`CSV файлаас ${imported.length} асуулт амжилттай импортлогдлоо!`);
      } else {
        showToast('CSV файлын формат буруу эсвэл хоосон байна.', 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      {/* Topic Picker & CSV Bulk Import */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex-1">
          <label className="block text-xs font-bold text-slate-500 mb-1">
            Сэдэв сонгох:
          </label>
          <select
            value={selectedTopicId}
            onChange={(e) => setSelectedTopicId(e.target.value)}
            className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-semibold bg-white"
          >
            {topics.map((t) => (
              <option key={t.id} value={t.id}>
                [{t.grade_or_level}] {t.title}
              </option>
            ))}
          </select>
        </div>

        <label className="cursor-pointer px-4 py-2.5 rounded-xl bg-[#EFF6FF] hover:bg-blue-100 text-[#0F294A] border border-blue-200 text-xs font-bold inline-flex items-center gap-2 self-end">
          <Upload className="w-4 h-4" />
          <span>CSV-ээр бөөнөөр оруулах</span>
          <input
            type="file"
            accept=".csv"
            onChange={handleCsvImport}
            className="hidden"
          />
        </label>
      </div>

      {/* Create New Question Form */}
      <form
        onSubmit={handleAddQuestion}
        className="bg-[#F8FAFC] p-6 rounded-2xl border border-slate-200 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-extrabold text-[#0F294A]">
            <div className="mb-6">
  <AdminAiImporter />
</div>
            Шинэ тест / бодлого нэмэх
          </h3>
          <div className="flex bg-white p-1 rounded-xl border border-slate-200 text-xs font-bold">
            <button
              type="button"
              onClick={() => {
                setQType('mcq');
                setCorrectAnswer('0');
              }}
              className={`px-3 py-1 rounded-lg ${
                qType === 'mcq' ? 'bg-[#0F294A] text-white' : 'text-slate-600'
              }`}
            >
              Тест (MCQ)
            </button>
            <button
              type="button"
              onClick={() => {
                setQType('problem');
                setCorrectAnswer('');
              }}
              className={`px-3 py-1 rounded-lg ${
                qType === 'problem' ? 'bg-[#0F294A] text-white' : 'text-slate-600'
              }`}
            >
              Бодлого (Problem)
            </button>
          </div>
        </div>

        <textarea
          required
          rows={2}
          value={qText}
          onChange={(e) => setQText(e.target.value)}
          placeholder="Асуулт эсвэл бодлогын өгүүлбэрийг бичнэ үү..."
          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm"
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            value={formulaHint}
            onChange={(e) => setFormulaHint(e.target.value)}
            placeholder="Томьёоны санамж (Заавал биш, Жнь: F = m·a)"
            className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm"
          />
          <input
            type="url"
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            placeholder="Зураг/Схемийн URL холбоос (Заавал биш)"
            className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm"
          />
        </div>

        {qType === 'mcq' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {options.map((opt, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="radio"
                  name="correctOpt"
                  checked={correctAnswer === String(idx)}
                  onChange={() => setCorrectAnswer(String(idx))}
                />
                <input
                  type="text"
                  required
                  value={opt}
                  onChange={(e) => {
                    const copy = [...options];
                    copy[idx] = e.target.value;
                    setOptions(copy);
                  }}
                  placeholder={`Сонголт ${['A', 'B', 'C', 'D'][idx]}`}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={correctAnswer}
              onChange={(e) => setCorrectAnswer(e.target.value)}
              placeholder="Зөв хариу (Жнь: 45.5)"
              className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm"
            />
            <input
              type="text"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              placeholder="Хэмжих нэгж (Жнь: м/с², Ж, Н)"
              className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm"
            />
            <input
              type="number"
              step="any"
              value={tolerance}
              onChange={(e) => setTolerance(e.target.value)}
              placeholder="Зөвшөөрөх зөрүү (Жнь: 0.05)"
              className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm"
            />
          </div>
        )}

        <input
          type="text"
          required
          value={explanation}
          onChange={(e) => setExplanation(e.target.value)}
          placeholder="Бодолт ба тайлбар (Шалгалтын дараа сурагчид харагдана) *"
          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm"
        />

        <div className="flex justify-end">
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-[#0F294A] hover:bg-[#1E3A8A] text-white text-sm font-semibold"
          >
            Санд хадгалах
          </button>
        </div>
      </form>

      {/* Existing Questions List */}
      <div className="space-y-3">
        <h4 className="text-sm font-bold text-slate-600">
          Энэ сэдвийн нийт асуулт ({topicQuestions.length})
        </h4>
        {topicQuestions.map((q, i) => (
          <div
            key={q.id}
            className="bg-white p-4 rounded-2xl border border-slate-200 flex items-start justify-between gap-4"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-[#EFF6FF] text-[#1E3A8A] text-[11px] font-bold uppercase">
                  {q.question_type === 'mcq' ? 'Тест' : 'Бодлого'}
                </span>
                <span className="text-xs font-bold text-slate-400">#{i + 1}</span>
              </div>
              <p className="font-bold text-sm text-[#0F294A]">{q.question_text}</p>
              <p className="text-xs text-[#10B981] font-semibold">
                Зөв хариу:{' '}
                {q.question_type === 'mcq'
                  ? q.options?.[Number(q.correct_answer)]
                  : `${q.correct_answer} ${q.unit || ''}`}
              </p>
            </div>
            <button
              onClick={() =>
                setConfirmModal({
                  title: 'Асуултыг устгах уу?',
                  message: 'Энэ асуултыг сангаас бүрмөсөн устгах уу?',
                  onConfirm: () => {
                    setQuestions((prev) => prev.filter((item) => item.id !== q.id));
                    showToast('Асуулт устгагдлаа.', 'info');
                  }
                })
              }
              className="p-2 text-slate-400 hover:text-[#EF4444]"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

// --- ADMIN TAB E: RESULTS MANAGEMENT & CSV EXPORT ---
function AdminResultsTab({
  attempts,
  setAttempts,
  students,
  topics,
  showToast
}) {
  const [filterStudent, setFilterStudent] = useState('all');
  const [filterTopic, setFilterTopic] = useState('all');

  const filteredAttempts = attempts.filter((a) => {
    const mSt = filterStudent === 'all' || a.student_id === filterStudent;
    const mTop = filterTopic === 'all' || a.topic_id === filterTopic;
    return mSt && mTop;
  });

  const exportCsv = () => {
    const header =
      'Student Name,Email,Grade/Level,Topic,Type,Score,Total,Percentage,Time(sec),Date\n';
    const rows = filteredAttempts
      .map((a) => {
        const st = students.find((s) => s.id === a.student_id);
        const top = topics.find((t) => t.id === a.topic_id);
        return `"${st?.full_name || 'Unknown'}","${st?.email || ''}","${
          st?.grade_or_level || ''
        }","${top?.title || ''}",${a.exercise_type},${a.score},${
          a.total_questions
        },${a.percentage}%,${a.time_spent},"${a.completed_at}"`;
      })
      .join('\n');

    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `physics_results_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    showToast('Үр дүнгийн тайлан CSV файлаар татагдлаа.');
  };

  return (
    <div className="space-y-6">
      <div className="bg-white p-4 rounded-2xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-3">
          <select
            value={filterStudent}
            onChange={(e) => setFilterStudent(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-white"
          >
            <option value="all">Бүх сурагч</option>
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.full_name} ({s.grade_or_level})
              </option>
            ))}
          </select>

          <select
            value={filterTopic}
            onChange={(e) => setFilterTopic(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-white"
          >
            <option value="all">Бүх сэдэв</option>
            {topics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
        </div>

        <button
          onClick={exportCsv}
          disabled={filteredAttempts.length === 0}
          className="px-4 py-2 rounded-xl bg-[#0F294A] hover:bg-[#1E3A8A] disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center gap-2"
        >
          <Download className="w-4 h-4" />
          <span>CSV Экспорт</span>
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
        {filteredAttempts.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Одоогоор шалгалтын үр дүн бүртгэгдээгүй байна.
          </div>
        ) : (
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-slate-200 text-slate-600">
                <th className="p-4 font-bold">Сурагч</th>
                <th className="p-4 font-bold">Сэдэв</th>
                <th className="p-4 font-bold">Төрөл</th>
                <th className="p-4 font-bold">Оноо</th>
                <th className="p-4 font-bold">Огноо</th>
                <th className="p-4 font-bold text-right">Үнэлгээ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredAttempts.map((att) => {
                const st = students.find((s) => s.id === att.student_id);
                const top = topics.find((t) => t.id === att.topic_id);
                return (
                  <tr key={att.id}>
                    <td className="p-4 font-bold text-[#0F294A]">
                      {st?.full_name || 'Сурагч'}
                    </td>
                    <td className="p-4 text-slate-700">{top?.title}</td>
                    <td className="p-4 text-xs uppercase font-semibold text-slate-500">
                      {att.exercise_type === 'mcq' ? 'Тест' : 'Бодлого'}
                    </td>
                    <td className="p-4 font-extrabold text-[#1E3A8A]">
                      {att.score}/{att.total_questions} ({att.percentage}%)
                    </td>
                    <td className="p-4 text-xs text-slate-500">
                      {new Date(att.completed_at).toLocaleDateString('mn-MN')}
                    </td>
                    <td className="p-4 text-right">
                      {att.needs_manual_review ? (
                        <button
                          onClick={() => {
                            setAttempts((prev) =>
                              prev.map((item) =>
                                item.id === att.id
                                  ? {
                                      ...item,
                                      needs_manual_review: false,
                                      score: item.total_questions,
                                      correct_answers: item.total_questions,
                                      percentage: 100
                                    }
                                  : item
                              )
                            );
                            showToast('Задгай бодлогыг баталгаажуулж үнэллээ.');
                          }}
                          className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 text-xs font-bold"
                        >
                          Баталгаажуулах
                        </button>
                      ) : (
                        <span className="text-xs font-semibold text-[#10B981]">
                          Баталгаажсан
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

// --- ADMIN TAB F: LEARNING MATERIALS & SUPABASE SQL/ENV SETUP ---
function AdminMaterialsAndSqlTab({ topics, setTopics, showToast }) {
  const [selectedTopicId, setSelectedTopicId] = useState(topics[0]?.id || '');
  const [matTitle, setMatTitle] = useState('');
  const [matContent, setMatContent] = useState('');
  const [matUrl, setMatUrl] = useState('');
  const [copiedSql, setCopiedSql] = useState(false);

  const handleAddMaterial = (e) => {
    e.preventDefault();
    if (!selectedTopicId || !matTitle.trim()) return;
    const newMat = {
      id: `mat-${Date.now()}`,
      title: matTitle.trim(),
      material_type: matUrl.trim() ? 'pdf' : 'formula_sheet',
      content_text: matContent.trim(),
      file_url: matUrl.trim()
    };

    setTopics((prev) =>
      prev.map((t) =>
        t.id === selectedTopicId
          ? { ...t, materials: [...(t.materials || []), newMat] }
          : t
      )
    );
    setMatTitle('');
    setMatContent('');
    setMatUrl('');
    showToast('Сургалтын материал нэмэгдлээ.');
  };

  const handleCopySql = () => {
    navigator.clipboard.writeText(SUPABASE_SQL_MIGRATION);
    setCopiedSql(true);
    showToast('Supabase SQL Migration код хуулагдлаа!');
    setTimeout(() => setCopiedSql(false), 3000);
  };

  return (
    <div className="space-y-8">
      {/* 1. Learning Materials Manager */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <h3 className="text-lg font-extrabold text-[#0F294A]">
          Сургалтын материал ба Томьёоны хураангуй нэмэх
        </h3>
        <form onSubmit={handleAddMaterial} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              value={selectedTopicId}
              onChange={(e) => setSelectedTopicId(e.target.value)}
              className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm bg-white"
            >
              {topics.map((t) => (
                <option key={t.id} value={t.id}>
                  [{t.grade_or_level}] {t.title}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              value={matTitle}
              onChange={(e) => setMatTitle(e.target.value)}
              placeholder="Материалын гарчиг (Жнь: Механикийн томьёо)"
              className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <textarea
            rows={2}
            value={matContent}
            onChange={(e) => setMatContent(e.target.value)}
            placeholder="Томьёо болон товч онолын тэмдэглэл..."
            className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
          />

          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="url"
              value={matUrl}
              onChange={(e) => setMatUrl(e.target.value)}
              placeholder="PDF эсвэл нэмэлт файлын URL холбоос (Заавал биш)"
              className="flex-1 px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-[#0F294A] text-white text-sm font-semibold shrink-0"
            >
              + Материал хадгалах
            </button>
          </div>
        </form>
      </div>

      {/* 2. Production Supabase Setup & SQL Schema */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-extrabold text-[#0F294A]">
              Supabase PostgreSQL & RLS Тохиргооны Заавар
            </h3>
            <p className="text-xs text-slate-500">
              Доорх SQL кодыг Supabase SQL Editor дээр ажиллуулснаар 8 хүснэгт, Row Level Security болон сервер талын автомат дүгнэх RPC функц бүрэн үүснэ.
            </p>
          </div>
          <button
            onClick={handleCopySql}
            className="px-4 py-2 rounded-xl bg-[#EFF6FF] hover:bg-blue-100 text-[#0F294A] border border-blue-200 text-xs font-bold inline-flex items-center gap-2 shrink-0"
          >
            {copiedSql ? (
              <>
                <CheckCheck className="w-4 h-4 text-[#10B981]" />
                <span>Хуулагдлаа</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                <span>SQL Код хуулах</span>
              </>
            )}
          </button>
        </div>

        <div className="p-4 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs space-y-1.5">
          <p className="font-bold text-[#0F294A]">.env.local Орчны хувьсагчид (Environment Variables):</p>
          <pre className="font-mono text-slate-700 overflow-x-auto">
{`NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-public-anon-key`}
          </pre>
        </div>

        <pre className="p-4 rounded-xl bg-slate-900 text-slate-100 text-xs font-mono overflow-x-auto max-h-96 leading-relaxed">
          {SUPABASE_SQL_MIGRATION}
        </pre>
      </div>
    </div>
  );
}
<AdminAiImporter
  onQuestionsExtracted={(newQuestions) => {
    // Хэрэв таны апп-д асуултуудын state байдаг бол энд нэмж өгнө:
    console.log('AI ангилсан асуултууд:', newQuestions);
  }}
/>
