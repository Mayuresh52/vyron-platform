import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  GripVertical,
  Link2,
  MessageCircle,
  Plus,
  Sparkles,
  Trash2,
  UserPlus,
} from "lucide-react";
import { api, errorText } from "../api";
import { useAuth } from "../AuthContext";
import Field from "../components/Field";
import { planText } from "../workoutText";

const list = (data) => (Array.isArray(data) ? data : data.results);
const GOALS = ["Fat Loss", "Muscle Gain", "Strength", "General Fitness", "Rehab"];
const LEVELS = ["Beginner", "Intermediate", "Advanced"];
const MUSCLES = ["Chest", "Back", "Shoulders", "Biceps", "Triceps", "Legs", "Core", "Cardio", "Full body"];
const TONE = {
  Chest: "bg-rose-500/15 text-rose-300",
  Back: "bg-sky-500/15 text-sky-300",
  Shoulders: "bg-amber-500/15 text-amber-300",
  Biceps: "bg-violet-500/15 text-violet-300",
  Triceps: "bg-fuchsia-500/15 text-fuchsia-300",
  Legs: "bg-emerald-500/15 text-emerald-300",
  Core: "bg-orange-500/15 text-orange-300",
  Cardio: "bg-cyan-500/15 text-cyan-300",
  "Full body": "bg-slate-500/20 text-slate-300",
};

const ART_STYLE = {
  biceps: {
    wrap: "border-violet-500/25 bg-violet-500/10 text-violet-300",
    glow: "from-violet-500/10 via-transparent to-transparent",
  },
  abs: {
    wrap: "border-orange-500/25 bg-orange-500/10 text-orange-300",
    glow: "from-orange-500/10 via-transparent to-transparent",
  },
  legs: {
    wrap: "border-emerald-500/25 bg-emerald-500/10 text-emerald-300",
    glow: "from-emerald-500/10 via-transparent to-transparent",
  },
  chest: {
    wrap: "border-rose-500/25 bg-rose-500/10 text-rose-300",
    glow: "from-rose-500/10 via-transparent to-transparent",
  },
  shoulders: {
    wrap: "border-amber-500/25 bg-amber-500/10 text-amber-300",
    glow: "from-amber-500/10 via-transparent to-transparent",
  },
  cardio: {
    wrap: "border-cyan-500/25 bg-cyan-500/10 text-cyan-300",
    glow: "from-cyan-500/10 via-transparent to-transparent",
  },
  fullbody: {
    wrap: "border-emerald-500/25 bg-emerald-500/10 text-emerald-300",
    glow: "from-emerald-500/10 via-transparent to-transparent",
  },
};

function MuscleIllustration({ type = "fullbody", className = "h-10 w-10" }) {
  switch (type) {
    case "biceps":
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          {/* Flexed Bicep & Forearm */}
          <path
            d="M15 46C12 41 12 33 17 28C20 25 24 24 27 25C29 20 34 17 39 18C44 19 47 23 47 28C47 32 45 35 42 37L46 43C48 46 46 50 42 50H23C19 50 17 48 15 46Z"
            fill="currentColor"
            fillOpacity="0.16"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Bicep Peak Contour */}
          <path
            d="M27 26C30 22 37 22 40 27C42 30 40 34 36 35"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          {/* Clenched Fist */}
          <rect
            x="43"
            y="14"
            width="10"
            height="9"
            rx="4"
            fill="currentColor"
            fillOpacity="0.24"
            stroke="currentColor"
            strokeWidth="2.2"
          />
          <path
            d="M44 23L42 31"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </svg>
      );

    case "abs":
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          {/* Torso V-Taper Outline */}
          <path
            d="M18 12L21 48C21.5 51 24 53 27 53H37C40 53 42.5 51 43 48L46 12"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          {/* Linea Alba Center Line */}
          <path
            d="M32 15V49"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeOpacity="0.65"
          />
          {/* 6-Pack Rectus Abdominis Blocks */}
          <rect x="24" y="16" width="6.5" height="7.5" rx="2.5" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.9" />
          <rect x="33.5" y="16" width="6.5" height="7.5" rx="2.5" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.9" />
          <rect x="24.5" y="26" width="6" height="7.5" rx="2.5" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.9" />
          <rect x="33.5" y="26" width="6" height="7.5" rx="2.5" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.9" />
          <rect x="25" y="36" width="5.5" height="8" rx="2.5" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.9" />
          <rect x="33.5" y="36" width="5.5" height="8" rx="2.5" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.9" />
        </svg>
      );

    case "legs":
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          {/* Athletic Quads & Calves */}
          <path
            d="M19 12H45L43 31C42.5 34 40 36 39 39L41 52H34L32 37L30 52H23L25 39C24 36 21.5 34 21 31L19 12Z"
            fill="currentColor"
            fillOpacity="0.16"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          {/* Quad Tear-Drop Muscle Lines */}
          <path
            d="M25 17C24 23 24.5 28 27 31"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M39 17C40 23 39.5 28 37 31"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      );

    case "chest":
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          {/* Pectorals & Barbell */}
          <path
            d="M12 18H52"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <rect x="9" y="13" width="4" height="10" rx="1.5" fill="currentColor" />
          <rect x="51" y="13" width="4" height="10" rx="1.5" fill="currentColor" />
          {/* Left & Right Pecs */}
          <path
            d="M16 28C16 25 19 24 23 24H30V36C30 39 27 41 23 41C18 41 16 37 16 32V28Z"
            fill="currentColor"
            fillOpacity="0.2"
            stroke="currentColor"
            strokeWidth="2.1"
          />
          <path
            d="M48 28C48 25 45 24 41 24H34V36C34 39 37 41 41 41C46 41 48 37 48 32V28Z"
            fill="currentColor"
            fillOpacity="0.2"
            stroke="currentColor"
            strokeWidth="2.1"
          />
        </svg>
      );

    case "shoulders":
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          {/* Deltoid Caps & Upper Traps */}
          <path
            d="M24 18L32 14L40 18"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M22 20C15 21 12 27 14 35C15 38 18 39 20 37L23 26"
            fill="currentColor"
            fillOpacity="0.2"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M42 20C49 21 52 27 50 35C49 38 46 39 44 37L41 26"
            fill="currentColor"
            fillOpacity="0.2"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M23 24L26 48H38L41 24"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case "cardio":
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          {/* Heart & ECG Pulse */}
          <path
            d="M32 50C32 50 13 38 13 24C13 18 17.5 14 23 14C26.8 14 30 16.1 32 19.2C34 16.1 37.2 14 41 14C46.5 14 51 18 51 24C51 38 32 50 32 50Z"
            fill="currentColor"
            fillOpacity="0.16"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M18 30H25L28 23L33 37L36 28H46"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    default:
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          {/* Heavy Dumbbell & Power Crest */}
          <rect x="11" y="21" width="5" height="22" rx="2" fill="currentColor" fillOpacity="0.25" stroke="currentColor" strokeWidth="2.1" />
          <rect x="17" y="17" width="6" height="30" rx="2.5" fill="currentColor" fillOpacity="0.25" stroke="currentColor" strokeWidth="2.1" />
          <path d="M23 32H41" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
          <rect x="41" y="17" width="6" height="30" rx="2.5" fill="currentColor" fillOpacity="0.25" stroke="currentColor" strokeWidth="2.1" />
          <rect x="48" y="21" width="5" height="22" rx="2" fill="currentColor" fillOpacity="0.25" stroke="currentColor" strokeWidth="2.1" />
        </svg>
      );
  }
}

function artForMuscles(muscles) {
  const set = new Set(muscles || []);
  if (set.has("Legs") && set.has("Core")) return "abs";
  if (set.has("Legs")) return "legs";
  if (set.has("Core") && !set.has("Chest") && !set.has("Back")) return "abs";
  if (set.has("Biceps")) return "biceps";
  if (set.has("Chest")) return "chest";
  if (set.has("Shoulders")) return "shoulders";
  if (set.has("Cardio")) return "cardio";
  return "fullbody";
}

const LIBRARY = {
  Chest: [
    "Barbell Bench Press",
    "Incline Dumbbell Press",
    "Dumbbell Fly",
    "Push-ups",
    "Cable Crossover",
    "Chest Dip",
    "Pec Deck Fly",
  ],
  Back: [
    "Lat Pulldown",
    "Seated Cable Row",
    "Barbell Row",
    "Pull-ups",
    "Deadlift",
    "One-arm Dumbbell Row",
    "T-Bar Row",
  ],
  Shoulders: [
    "Overhead Press",
    "Lateral Raise",
    "Rear Delt Fly",
    "Face Pull",
    "Arnold Press",
    "Front Raise",
    "Dumbbell Shrugs",
  ],
  Biceps: [
    "Barbell Curl",
    "Hammer Curl",
    "Incline Dumbbell Curl",
    "Preacher Curl",
    "Cable Biceps Curl",
  ],
  Triceps: [
    "Triceps Pushdown",
    "Skull Crusher",
    "Overhead Triceps Extension",
    "Bench Dip",
    "Rope Pushdown",
  ],
  Legs: [
    "Back Squat",
    "Leg Press",
    "Romanian Deadlift",
    "Walking Lunges",
    "Leg Extension",
    "Leg Curl",
    "Goblet Squat",
    "Hip Thrust",
    "Calf Raise",
  ],
  Core: [
    "Plank",
    "Crunches",
    "Hanging Leg Raise",
    "Russian Twist",
    "Cable Crunch",
    "Mountain Climbers",
    "Bicycle Crunches",
  ],
  Cardio: [
    "Treadmill Run",
    "Treadmill HIIT Sprints",
    "Incline Treadmill Walk",
    "Cycling",
    "Jump Rope",
    "Rowing Machine",
    "Battle Ropes",
  ],
  "Full body": ["Burpees", "Kettlebell Swing", "Farmer's Walk"],
};

const EXERCISES = Object.entries(LIBRARY).flatMap(([muscle, names]) =>
  names.map((name) => ({ name, muscle })),
);
const MUSCLE_OF = Object.fromEntries(EXERCISES.map((e) => [e.name, e.muscle]));

const ex = (exercise, sets, reps, rest = 60) => ({
  exercise,
  muscle: MUSCLE_OF[exercise] || "",
  sets,
  reps,
  rest,
});
const day = (title, items) => ({ title, items });

const push = day("Push · Chest, Shoulders, Triceps", [
  ex("Barbell Bench Press", 4, "8-10", 90),
  ex("Incline Dumbbell Press", 3, "10-12", 75),
  ex("Overhead Press", 3, "8-10", 90),
  ex("Lateral Raise", 3, "12-15", 45),
  ex("Triceps Pushdown", 3, "10-12", 60),
  ex("Overhead Triceps Extension", 3, "12", 60),
]);
const pull = day("Pull · Back, Biceps", [
  ex("Pull-ups", 4, "6-10", 90),
  ex("Barbell Row", 4, "8-10", 90),
  ex("Seated Cable Row", 3, "10-12", 75),
  ex("Face Pull", 3, "12-15", 45),
  ex("Barbell Curl", 3, "10-12", 60),
  ex("Hammer Curl", 3, "12", 60),
]);
const legs = day("Legs & Core", [
  ex("Back Squat", 4, "8-10", 120),
  ex("Romanian Deadlift", 3, "10", 90),
  ex("Leg Press", 3, "12", 90),
  ex("Leg Curl", 3, "12", 60),
  ex("Calf Raise", 4, "15", 45),
  ex("Hanging Leg Raise", 3, "12", 45),
]);

const TEMPLATES = [
  {
    key: "brosplit",
    category: "splits",
    art: "biceps",
    name: "Classic Bro Split (5-Day)",
    subtitle: "Body-Part Hypertrophy · Intermediate",
    goal: "Muscle Gain",
    difficulty: "Intermediate",
    days: [
      day("Day 1 · Chest", [
        ex("Barbell Bench Press", 4, "8-10", 90),
        ex("Incline Dumbbell Press", 4, "10-12", 75),
        ex("Cable Crossover", 3, "12-15", 60),
        ex("Pec Deck Fly", 3, "12-15", 60),
        ex("Push-ups", 3, "15", 45),
      ]),
      day("Day 2 · Back", [
        ex("Deadlift", 3, "6-8", 120),
        ex("Lat Pulldown", 4, "10-12", 75),
        ex("Barbell Row", 4, "8-10", 90),
        ex("Seated Cable Row", 3, "12", 60),
        ex("One-arm Dumbbell Row", 3, "10-12", 60),
      ]),
      day("Day 3 · Shoulders", [
        ex("Overhead Press", 4, "8-10", 90),
        ex("Arnold Press", 3, "10-12", 75),
        ex("Lateral Raise", 4, "12-15", 45),
        ex("Rear Delt Fly", 3, "12-15", 45),
        ex("Dumbbell Shrugs", 3, "12-15", 45),
      ]),
      day("Day 4 · Biceps & Triceps", [
        ex("Barbell Curl", 4, "10-12", 60),
        ex("Triceps Pushdown", 4, "10-12", 60),
        ex("Incline Dumbbell Curl", 3, "12", 60),
        ex("Skull Crusher", 3, "10-12", 60),
        ex("Hammer Curl", 3, "12", 45),
        ex("Overhead Triceps Extension", 3, "12", 45),
      ]),
      day("Day 5 · Legs & Abs", [
        ex("Back Squat", 4, "8-10", 120),
        ex("Leg Press", 4, "10-12", 90),
        ex("Romanian Deadlift", 3, "10", 90),
        ex("Leg Extension", 3, "12-15", 60),
        ex("Calf Raise", 4, "15", 45),
        ex("Cable Crunch", 3, "15", 45),
      ]),
    ],
  },
  {
    key: "cardio",
    category: "cardio",
    art: "cardio",
    name: "HIIT & Cardio Conditioning Session",
    subtitle: "Endurance & Fat Burn · All Levels",
    goal: "Fat Loss",
    difficulty: "Beginner",
    days: [
      day("Cardio & Conditioning", [
        ex("Incline Treadmill Walk", 1, "8 min", 30),
        ex("Treadmill HIIT Sprints", 6, "30s sprint / 45s walk", 45),
        ex("Rowing Machine", 3, "500 m", 60),
        ex("Battle Ropes", 4, "30s", 45),
        ex("Jump Rope", 4, "60s", 30),
        ex("Burpees", 3, "12", 45),
        ex("Mountain Climbers", 3, "30s", 30),
        ex("Plank", 3, "45s", 30),
      ]),
    ],
  },
  {
    key: "chest_triceps",
    category: "focus",
    art: "chest",
    name: "Chest & Triceps Hypertrophy",
    subtitle: "Upper Push Focus · Intermediate",
    goal: "Muscle Gain",
    difficulty: "Intermediate",
    days: [
      day("Chest & Triceps", [
        ex("Barbell Bench Press", 4, "8-10", 90),
        ex("Incline Dumbbell Press", 4, "10-12", 75),
        ex("Cable Crossover", 3, "12-15", 60),
        ex("Chest Dip", 3, "10-12", 60),
        ex("Triceps Pushdown", 4, "10-12", 60),
        ex("Overhead Triceps Extension", 3, "12", 60),
        ex("Rope Pushdown", 3, "15", 45),
      ]),
    ],
  },
  {
    key: "back_biceps",
    category: "focus",
    art: "biceps",
    name: "Back & Biceps Mass Builder",
    subtitle: "Upper Pull Focus · Intermediate",
    goal: "Muscle Gain",
    difficulty: "Intermediate",
    days: [
      day("Back & Biceps", [
        ex("Pull-ups", 4, "6-10", 90),
        ex("Lat Pulldown", 4, "10-12", 75),
        ex("Barbell Row", 4, "8-10", 90),
        ex("Seated Cable Row", 3, "12", 60),
        ex("Barbell Curl", 4, "10-12", 60),
        ex("Incline Dumbbell Curl", 3, "12", 60),
        ex("Hammer Curl", 3, "12-15", 45),
      ]),
    ],
  },
  {
    key: "shoulders_abs",
    category: "focus",
    art: "abs",
    name: "Shoulders & Abs Sculpt",
    subtitle: "Delts & Core Definition · All Levels",
    goal: "General Fitness",
    difficulty: "Intermediate",
    days: [
      day("Shoulders & Abs", [
        ex("Overhead Press", 4, "8-10", 90),
        ex("Arnold Press", 3, "10-12", 75),
        ex("Lateral Raise", 4, "15", 45),
        ex("Face Pull", 3, "15", 45),
        ex("Hanging Leg Raise", 4, "12", 45),
        ex("Cable Crunch", 3, "15", 45),
        ex("Russian Twist", 3, "20", 30),
        ex("Plank", 3, "60s", 30),
      ]),
    ],
  },
  {
    key: "legs_abs",
    category: "focus",
    art: "abs",
    name: "Legs & Abs Power Session",
    subtitle: "Lower Body & Core · Intermediate",
    goal: "Strength",
    difficulty: "Intermediate",
    days: [
      day("Legs & Abs", [
        ex("Back Squat", 4, "8-10", 120),
        ex("Leg Press", 4, "10-12", 90),
        ex("Romanian Deadlift", 3, "10", 90),
        ex("Walking Lunges", 3, "12 each", 60),
        ex("Leg Curl", 3, "12", 60),
        ex("Calf Raise", 4, "15", 45),
        ex("Hanging Leg Raise", 3, "12", 45),
        ex("Plank", 3, "45s", 30),
      ]),
    ],
  },
  {
    key: "ppl",
    category: "splits",
    art: "shoulders",
    name: "Push / Pull / Legs (6-Day Split)",
    subtitle: "High-Volume Hypertrophy · Intermediate",
    goal: "Muscle Gain",
    difficulty: "Intermediate",
    days: [push, pull, legs, push, pull, legs].map((d, i) => ({
      ...d,
      title: `${d.title} ${i < 3 ? "A" : "B"}`,
    })),
  },
  {
    key: "upperlower",
    category: "splits",
    art: "fullbody",
    name: "Upper / Lower Strength (4-Day)",
    subtitle: "Strength Progression · Intermediate",
    goal: "Strength",
    difficulty: "Intermediate",
    days: [
      day("Upper A", [
        ex("Barbell Bench Press", 4, "6", 120),
        ex("Barbell Row", 4, "6", 120),
        ex("Overhead Press", 3, "8", 90),
        ex("Lat Pulldown", 3, "10", 75),
        ex("Barbell Curl", 2, "12", 60),
        ex("Triceps Pushdown", 2, "12", 60),
      ]),
      day("Lower A", [
        ex("Back Squat", 4, "6", 150),
        ex("Romanian Deadlift", 3, "8", 120),
        ex("Leg Press", 3, "10", 90),
        ex("Leg Curl", 3, "12", 60),
        ex("Calf Raise", 3, "15", 45),
      ]),
      day("Upper B", [
        ex("Incline Dumbbell Press", 4, "8", 90),
        ex("Pull-ups", 4, "6-8", 120),
        ex("Arnold Press", 3, "10", 75),
        ex("Seated Cable Row", 3, "10", 75),
        ex("Hammer Curl", 2, "12", 60),
        ex("Skull Crusher", 2, "12", 60),
      ]),
      day("Lower B", [
        ex("Deadlift", 3, "5", 180),
        ex("Walking Lunges", 3, "10", 90),
        ex("Hip Thrust", 3, "10", 90),
        ex("Leg Extension", 3, "12", 60),
        ex("Plank", 3, "45s", 45),
      ]),
    ],
  },
  {
    key: "beginner",
    category: "splits",
    art: "legs",
    name: "Beginner Full-Body Circuit (3-Day)",
    subtitle: "Fat Loss & Foundation · Beginner",
    goal: "Fat Loss",
    difficulty: "Beginner",
    days: [
      day("Full Body A", [
        ex("Goblet Squat", 3, "12", 45),
        ex("Push-ups", 3, "10", 45),
        ex("Seated Cable Row", 3, "12", 45),
        ex("Plank", 3, "30s", 30),
        ex("Treadmill Run", 1, "10 min", 0),
      ]),
      day("Full Body B", [
        ex("Leg Press", 3, "12", 45),
        ex("Incline Dumbbell Press", 3, "12", 45),
        ex("Lat Pulldown", 3, "12", 45),
        ex("Mountain Climbers", 3, "30s", 30),
        ex("Cycling", 1, "10 min", 0),
      ]),
      day("Full Body C", [
        ex("Hip Thrust", 3, "12", 45),
        ex("Lateral Raise", 3, "12", 45),
        ex("One-arm Dumbbell Row", 3, "12", 45),
        ex("Crunches", 3, "15", 30),
        ex("Rowing Machine", 1, "10 min", 0),
      ]),
    ],
  },
  {
    key: "core",
    category: "cardio",
    art: "abs",
    name: "Core & Functional Conditioning",
    subtitle: "Athletic & Mobility · 45 mins",
    goal: "General Fitness",
    difficulty: "Intermediate",
    days: [
      day("Core & Functional", [
        ex("Kettlebell Swing", 3, "15", 45),
        ex("Plank", 3, "45s", 30),
        ex("Russian Twist", 3, "20", 30),
        ex("Hanging Leg Raise", 3, "10", 45),
        ex("Burpees", 3, "12", 45),
        ex("Farmer's Walk", 3, "40 m", 45),
        ex("Jump Rope", 3, "60s", 30),
      ]),
    ],
  },
];

const TEMPLATE_FILTERS = [
  { id: "all", label: "All Presets" },
  { id: "splits", label: "Multi-Day Splits" },
  { id: "focus", label: "Muscle Focus" },
  { id: "cardio", label: "Cardio & Core" },
];

let seq = 0;
const uid = () => ++seq;
const blankItem = () => ({ id: uid(), exercise: "", muscle: "", sets: 3, reps: "10-12", rest: 60, link: false, notes: "" });
const blankDay = () => ({ id: uid(), title: "", items: [blankItem()] });
const emptyForm = () => ({ name: "", goal: "", difficulty: "", notes: "", days: [blankDay()] });

function formFromTemplate(t) {
  return {
    name: t.name,
    goal: t.goal,
    difficulty: t.difficulty,
    notes: "",
    days: t.days.map((d) => ({
      id: uid(),
      title: d.title,
      items: d.items.map((i) => ({ ...i, id: uid(), link: false, notes: "" })),
    })),
  };
}

function formFromPlan(plan) {
  const byDay = {};
  plan.items.forEach((it) => (byDay[it.day] = byDay[it.day] || []).push(it));
  const keys = Object.keys(byDay)
    .map(Number)
    .sort((a, b) => a - b);
  const days = keys.map((k) => {
    const items = byDay[k];
    return {
      id: uid(),
      title: items[0].day_title || "",
      items: items.map((it, i) => ({
        id: uid(),
        exercise: it.exercise,
        muscle: it.muscle || MUSCLE_OF[it.exercise] || "",
        sets: it.sets,
        reps: it.reps,
        rest: it.rest_seconds ?? 60,
        notes: it.notes || "",
        link: i > 0 && it.superset != null && it.superset === items[i - 1].superset,
      })),
    };
  });
  return {
    name: plan.name,
    goal: plan.goal,
    difficulty: plan.difficulty || "",
    notes: plan.notes,
    days: days.length ? days : [blankDay()],
  };
}

function toBody(form) {
  const items = [];
  let order = 0;
  let group = 0;
  form.days.forEach((d, di) => {
    d.items
      .filter((it) => it.exercise.trim())
      .forEach((it, i) => {
        if (!(it.link && i > 0)) group += 1;
        items.push({
          day: di + 1,
          day_title: d.title.trim(),
          order: ++order,
          exercise: it.exercise.trim(),
          muscle: it.muscle,
          sets: Number(it.sets) || 1,
          reps: String(it.reps).trim() || "10",
          rest_seconds: Number(it.rest) || 0,
          notes: it.notes || "",
          _g: group,
        });
      });
  });
  const counts = {};
  items.forEach((i) => (counts[i._g] = (counts[i._g] || 0) + 1));
  return {
    name: form.name.trim(),
    goal: form.goal,
    difficulty: form.difficulty,
    notes: form.notes,
    items: items.map(({ _g, ...rest }) => ({
      ...rest,
      superset: counts[_g] > 1 ? _g : null,
    })),
  };
}

function summary(plan) {
  const perDay = {};
  const muscles = {};
  plan.items.forEach((i) => {
    perDay[i.day] =
      (perDay[i.day] || 0) + ((Number(i.sets) || 1) * ((i.rest_seconds ?? 60) + 40)) / 60;
    const m = i.muscle || MUSCLE_OF[i.exercise];
    if (m) muscles[m] = (muscles[m] || 0) + 1;
  });
  const values = Object.values(perDay);
  const avg = values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
  return {
    days: values.length,
    exercises: plan.items.length,
    minutes: values.length ? Math.max(5, Math.round(avg / 5) * 5) : 0,
    focus: Object.entries(muscles)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([m]) => m),
  };
}

const inputCls =
  "rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-sm text-slate-100 focus:border-emerald-400 focus:outline-none";

function initials(name) {
  return (name || "?")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");
}

function Chip({ active, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full border px-3 py-1 text-sm transition ${
        active
          ? "border-emerald-500 bg-emerald-500/15 text-emerald-400"
          : "border-slate-700 text-slate-300 hover:bg-slate-800"
      }`}
    >
      {children}
    </button>
  );
}

function Mini({ label, children }) {
  return (
    <label className="flex flex-col gap-0.5">
      <span className="text-[11px] text-slate-500">{label}</span>
      {children}
    </label>
  );
}

function ExercisePicker({ value, onType, onPick }) {
  const [open, setOpen] = useState(false);
  const q = value.trim().toLowerCase();
  const options = EXERCISES.filter(
    (e) => !q || e.name.toLowerCase().includes(q) || e.muscle.toLowerCase().includes(q),
  ).slice(0, 8);
  return (
    <div className="relative min-w-[170px] flex-1">
      <Mini label="Exercise">
        <input
          className={`${inputCls} w-full`}
          value={value}
          onChange={(e) => {
            onType(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          placeholder="Search or type your own"
        />
      </Mini>
      {open && options.length > 0 && (
        <ul className="absolute z-20 mt-1 w-full overflow-hidden rounded-xl border border-slate-700 bg-slate-900 shadow-xl">
          {options.map((o) => (
            <li key={o.name}>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onPick(o);
                  setOpen(false);
                }}
                className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-slate-800"
              >
                <span>{o.name}</span>
                <span className={`rounded-full px-2 py-0.5 text-[11px] ${TONE[o.muscle]}`}>
                  {o.muscle}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function AssignModal({ plan, onClose, onDone }) {
  const [search, setSearch] = useState("");
  const [matches, setMatches] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    const q = search.trim();
    if (q.length < 2) {
      setMatches([]);
      return undefined;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      api(`/members/?${new URLSearchParams({ search: q, is_active: "true" })}`)
        .then((r) => !cancelled && setMatches(r.results.slice(0, 6)))
        .catch(() => {});
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search]);

  async function assign(member) {
    setBusy(true);
    setError("");
    try {
      await api("/member-workout-plans/", {
        method: "POST",
        body: { member: member.id, plan: plan.id },
      });
      onDone();
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="w-full max-w-md space-y-3 rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-xl">
        <h2 className="text-lg font-semibold">Assign “{plan.name}”</h2>
        <input
          autoFocus
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search member by name or phone"
          className={`${inputCls} w-full py-2`}
        />
        {matches.map((m) => (
          <button
            key={m.id}
            type="button"
            disabled={busy}
            onClick={() => assign(m)}
            className="flex w-full items-center justify-between rounded-lg bg-slate-800/60 px-3 py-2 text-left text-sm hover:bg-slate-800 disabled:opacity-50"
          >
            <span className="font-medium">{m.full_name}</span>
            <span className="text-slate-400">{m.phone}</span>
          </button>
        ))}
        <p className="text-xs text-slate-500">
          If the member already has a plan, it ends and this one replaces it. Their history is kept.
        </p>
        {error && <p className="text-sm text-red-400">{error}</p>}
        <button
          type="button"
          onClick={onClose}
          className="text-sm text-slate-400 hover:text-slate-200"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

function RoutineCard({ plan, canWrite, gymName, onEdit, onToggle, onAssign }) {
  const s = summary(plan);
  const artKey = artForMuscles(s.focus);
  const artTheme = ART_STYLE[artKey] || ART_STYLE.fullbody;
  const share = `https://wa.me/?text=${encodeURIComponent(planText(plan, gymName))}`;
  return (
    <li className="space-y-3 rounded-2xl border border-white/[0.07] bg-slate-800/50 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3.5">
          <div
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border ${artTheme.wrap}`}
          >
            <MuscleIllustration type={artKey} className="h-9 w-9" />
          </div>
          <div className="space-y-1.5">
            <p className="text-lg font-semibold">{plan.name}</p>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {plan.goal && (
                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-emerald-400">
                  {plan.goal}
                </span>
              )}
              {plan.difficulty && (
                <span className="rounded-full bg-slate-700 px-2 py-0.5 text-slate-300">
                  {plan.difficulty}
                </span>
              )}
              {!plan.is_active && (
                <span className="rounded-full bg-slate-700 px-2 py-0.5 text-slate-400">
                  Archived
                </span>
              )}
            </div>
            <p className="text-sm text-slate-400">
              {s.days} Day{s.days === 1 ? "" : "s"} · {s.exercises} Exercises · ~{s.minutes}{" "}
              mins/session
            </p>
            <div className="flex flex-wrap gap-1.5">
              {s.focus.map((m) => (
                <span key={m} className={`rounded-full px-2 py-0.5 text-[11px] ${TONE[m]}`}>
                  {m}
                </span>
              ))}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 text-sm text-slate-400">
          {plan.assigned_names.length > 0 && (
            <div className="flex -space-x-2">
              {plan.assigned_names.map((n, i) => (
                <span
                  key={i}
                  title={n}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-700 text-[11px] font-semibold text-slate-200 ring-2 ring-[#151f30]"
                >
                  {initials(n)}
                </span>
              ))}
            </div>
          )}
          <span>
            {plan.assigned_count
              ? `Assigned to ${plan.assigned_count} member${plan.assigned_count === 1 ? "" : "s"}`
              : "Not assigned yet"}
          </span>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {canWrite && plan.is_active && (
          <button
            onClick={() => onAssign(plan)}
            className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-sm font-semibold text-slate-900 hover:bg-emerald-400"
          >
            <UserPlus size={15} /> Assign to Member
          </button>
        )}
        <a
          href={share}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1.5 rounded-lg border border-slate-600 px-3 py-1.5 text-sm text-emerald-400 hover:bg-emerald-500/10"
        >
          <MessageCircle size={15} /> Share on WhatsApp
        </a>
        {canWrite && (
          <>
            <button
              onClick={() => onEdit(plan)}
              className="rounded-lg border border-slate-600 px-3 py-1.5 text-sm hover:bg-slate-800"
            >
              Edit
            </button>
            <button
              onClick={() => onToggle(plan)}
              className="rounded-lg border border-slate-600 px-3 py-1.5 text-sm hover:bg-slate-800"
            >
              {plan.is_active ? "Archive" : "Restore"}
            </button>
          </>
        )}
      </div>
    </li>
  );
}

function Templates({ heading, busyKey, onAdd, onCustomise }) {
  const [filter, setFilter] = useState("all");

  const filtered = useMemo(() => {
    if (filter === "all") return TEMPLATES;
    return TEMPLATES.filter((t) => t.category === filter);
  }, [filter]);

  return (
    <section className="space-y-3.5 rounded-2xl border border-white/[0.07] bg-slate-900/50 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Sparkles size={15} className="text-emerald-400" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">
            {heading} ({filtered.length})
          </h2>
        </div>

        <div className="inline-flex flex-wrap rounded-xl border border-white/[0.07] bg-slate-950/70 p-1 text-xs">
          {TEMPLATE_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                filter === f.id
                  ? "bg-emerald-500 text-slate-950"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((t) => {
          const totalExercises = t.days.reduce((n, d) => n + d.items.length, 0);
          const muscles = [
            ...new Set(t.days.flatMap((d) => d.items.map((i) => i.muscle)).filter(Boolean)),
          ].slice(0, 4);
          const artKey = t.art || artForMuscles(muscles);
          const artTheme = ART_STYLE[artKey] || ART_STYLE.fullbody;

          return (
            <div
              key={t.key}
              className={`group relative flex flex-col justify-between space-y-3.5 overflow-hidden rounded-2xl border border-white/[0.07] bg-gradient-to-br ${artTheme.glow} bg-slate-800/55 p-4 transition hover:border-emerald-500/35`}
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-start gap-3">
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-transform duration-200 group-hover:scale-105 ${artTheme.wrap}`}
                    >
                      <MuscleIllustration type={artKey} className="h-8 w-8" />
                    </div>
                    <div>
                      <p className="font-bold leading-snug text-slate-100">{t.name}</p>
                      <p className="mt-0.5 text-xs text-slate-400">{t.subtitle}</p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                    {t.days.length}d · {totalExercises} ex
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {muscles.map((m) => (
                    <span
                      key={m}
                      className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${TONE[m]}`}
                    >
                      {m}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={busyKey === t.key}
                  onClick={() => onAdd(t)}
                  className="flex-1 rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
                >
                  {busyKey === t.key ? "Adding..." : "Add to my plans"}
                </button>
                <button
                  type="button"
                  onClick={() => onCustomise(t)}
                  className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-white/[0.08]"
                >
                  Customise
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export default function Workouts() {
  const { session, can } = useAuth();
  const canWrite = can("build_workouts");
  const gymName = session.gym ? session.gym.name : "our gym";
  const drag = useRef(null);

  const [plans, setPlans] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [activeDay, setActiveDay] = useState(0);
  const [editingId, setEditingId] = useState(null);
  const [assigning, setAssigning] = useState(null);
  const [busyKey, setBusyKey] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    api("/workout-plans/")
      .then((data) => !cancelled && setPlans(list(data)))
      .catch((err) => !cancelled && setError(errorText(err)));
    return () => {
      cancelled = true;
    };
  }, [reload]);

  const setField = (name, value) => setForm((f) => ({ ...f, [name]: value }));
  const patchDay = (di, patch) =>
    setForm((f) => ({ ...f, days: f.days.map((d, i) => (i === di ? { ...d, ...patch } : d)) }));
  const updateItem = (di, ii, patch) =>
    setForm((f) => ({
      ...f,
      days: f.days.map((d, i) =>
        i === di
          ? { ...d, items: d.items.map((it, j) => (j === ii ? { ...it, ...patch } : it)) }
          : d,
      ),
    }));
  const addItem = (di) => patchDay(di, { items: [...form.days[di].items, blankItem()] });
  const removeItem = (di, ii) => {
    const items = form.days[di].items.filter((_, j) => j !== ii);
    patchDay(di, { items: items.length ? items : [blankItem()] });
  };
  function move(di, from, to) {
    const items = [...form.days[di].items];
    if (to < 0 || to >= items.length || from === to) return;
    const [moved] = items.splice(from, 1);
    items.splice(to, 0, moved);
    patchDay(di, { items });
  }
  function addDay() {
    setForm((f) => ({ ...f, days: [...f.days, blankDay()] }));
    setActiveDay(form.days.length);
  }
  function removeDay(di) {
    if (!window.confirm(`Remove Day ${di + 1} and its exercises?`)) return;
    setForm((f) => ({ ...f, days: f.days.filter((_, i) => i !== di) }));
    setActiveDay(Math.max(0, di - 1));
  }

  function load(nextForm, id = null) {
    setEditingId(id);
    setForm(nextForm);
    setActiveDay(0);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function cancelEdit() {
    setEditingId(null);
    setForm(emptyForm());
    setActiveDay(0);
  }

  async function save(event) {
    event.preventDefault();
    setError("");
    const body = toBody(form);
    if (!body.name) return setError("Give the plan a name.");
    if (body.items.length === 0) return setError("Add at least one exercise.");
    setBusy(true);
    try {
      await api(editingId ? `/workout-plans/${editingId}/` : "/workout-plans/", {
        method: editingId ? "PATCH" : "POST",
        body,
      });
      cancelEdit();
      setReload((n) => n + 1);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  async function addTemplate(t) {
    setError("");
    setBusyKey(t.key);
    try {
      await api("/workout-plans/", { method: "POST", body: toBody(formFromTemplate(t)) });
      setReload((n) => n + 1);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusyKey(null);
    }
  }

  async function toggleActive(plan) {
    setError("");
    try {
      await api(`/workout-plans/${plan.id}/`, {
        method: "PATCH",
        body: { is_active: !plan.is_active },
      });
      setReload((n) => n + 1);
    } catch (err) {
      setError(errorText(err));
    }
  }

  const day = form.days[Math.min(activeDay, form.days.length - 1)];
  const di = Math.min(activeDay, form.days.length - 1);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-emerald-400">Workout plans</h1>
          <p className="mt-0.5 text-xs text-slate-400">
            Build custom routines or deploy pre-built splits, cardio sessions, and muscle-focus workouts
          </p>
        </div>
      </div>

      {error && <p className="text-sm text-red-400">{error}</p>}

      {canWrite && (
        <form
          onSubmit={save}
          className="space-y-5 rounded-2xl border border-white/[0.07] bg-slate-800/50 p-4 sm:p-5"
        >
          <h2 className="font-semibold">{editingId ? "Edit plan" : "New plan"}</h2>
          <Field
            label="Plan name"
            required
            value={form.name}
            onChange={(e) => setField("name", e.target.value)}
          />

          <div className="space-y-2">
            <p className="text-sm text-slate-400">Goal</p>
            <div className="flex flex-wrap gap-2">
              {GOALS.map((g) => (
                <Chip
                  key={g}
                  active={form.goal === g}
                  onClick={() => setField("goal", form.goal === g ? "" : g)}
                >
                  {g}
                </Chip>
              ))}
            </div>
            <p className="pt-1 text-sm text-slate-400">Difficulty</p>
            <div className="flex flex-wrap gap-2">
              {LEVELS.map((l) => (
                <Chip
                  key={l}
                  active={form.difficulty === l}
                  onClick={() => setField("difficulty", form.difficulty === l ? "" : l)}
                >
                  {l}
                </Chip>
              ))}
            </div>
          </div>

          <Field
            label="Notes (optional)"
            value={form.notes}
            onChange={(e) => setField("notes", e.target.value)}
          />

          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              {form.days.map((d, i) => (
                <Chip key={d.id} active={i === di} onClick={() => setActiveDay(i)}>
                  <span className="inline-block max-w-[180px] truncate align-bottom">
                    Day {i + 1}
                    {d.title ? ` · ${d.title}` : ""}
                  </span>
                </Chip>
              ))}
              <button
                type="button"
                onClick={addDay}
                className="flex items-center gap-1 rounded-full border border-dashed border-slate-600 px-3 py-1 text-sm text-emerald-400 hover:bg-emerald-500/10"
              >
                <Plus size={14} /> Add Day
              </button>
            </div>

            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-[220px] flex-1">
                <Field
                  label={`Day ${di + 1} title (e.g. Chest & Triceps)`}
                  value={day.title}
                  onChange={(e) => patchDay(di, { title: e.target.value })}
                />
              </div>
              {form.days.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeDay(di)}
                  className="pb-2 text-sm text-slate-400 hover:text-red-400"
                >
                  Remove this day
                </button>
              )}
            </div>

            <div>
              {day.items.map((item, ii) => (
                <div key={item.id}>
                  {ii > 0 && (
                    <div className="flex justify-center py-0.5">
                      <button
                        type="button"
                        onClick={() => updateItem(di, ii, { link: !item.link })}
                        title={
                          item.link
                            ? "Unlink superset"
                            : "Link as a superset with the exercise above"
                        }
                        className={`rounded-full p-1 ${
                          item.link
                            ? "bg-emerald-500/20 text-emerald-400"
                            : "text-slate-600 hover:text-slate-300"
                        }`}
                      >
                        <Link2 size={14} />
                      </button>
                    </div>
                  )}
                  <div
                    data-row
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (drag.current && drag.current.di === di) move(di, drag.current.ii, ii);
                      drag.current = null;
                    }}
                    className={`flex flex-wrap items-end gap-2 rounded-xl border bg-slate-900/40 p-3 ${
                      item.link ? "border-emerald-500/50" : "border-slate-700"
                    }`}
                  >
                    <span
                      draggable
                      onDragStart={(e) => {
                        drag.current = { di, ii };
                        e.dataTransfer.effectAllowed = "move";
                        e.dataTransfer.setData("text/plain", "row");
                        const row = e.currentTarget.closest("[data-row]");
                        if (row) e.dataTransfer.setDragImage(row, 0, 0);
                      }}
                      title="Drag to reorder"
                      className="cursor-grab self-center text-slate-500"
                    >
                      <GripVertical size={18} />
                    </span>
                    <ExercisePicker
                      value={item.exercise}
                      onType={(v) => updateItem(di, ii, { exercise: v })}
                      onPick={(o) => updateItem(di, ii, { exercise: o.name, muscle: o.muscle })}
                    />
                    <Mini label="Muscle">
                      <select
                        value={item.muscle}
                        onChange={(e) => updateItem(di, ii, { muscle: e.target.value })}
                        className={`rounded-full border-0 px-2 py-1.5 text-xs ${
                          TONE[item.muscle] || "bg-slate-800 text-slate-400"
                        }`}
                      >
                        <option value="">Muscle</option>
                        {MUSCLES.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </Mini>
                    <Mini label="Sets">
                      <input
                        className={`${inputCls} w-16`}
                        type="number"
                        min="1"
                        value={item.sets}
                        onChange={(e) => updateItem(di, ii, { sets: e.target.value })}
                      />
                    </Mini>
                    <Mini label="Reps">
                      <input
                        className={`${inputCls} w-20`}
                        value={item.reps}
                        onChange={(e) => updateItem(di, ii, { reps: e.target.value })}
                      />
                    </Mini>
                    <Mini label="Rest (s)">
                      <input
                        className={`${inputCls} w-20`}
                        type="number"
                        min="0"
                        step="5"
                        value={item.rest}
                        onChange={(e) => updateItem(di, ii, { rest: e.target.value })}
                      />
                    </Mini>
                    <div className="flex items-center gap-0.5 self-end pb-1">
                      <button
                        type="button"
                        onClick={() => move(di, ii, ii - 1)}
                        disabled={ii === 0}
                        title="Move up"
                        className="rounded p-1 text-slate-500 hover:text-slate-200 disabled:opacity-30"
                      >
                        <ArrowUp size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => move(di, ii, ii + 1)}
                        disabled={ii === day.items.length - 1}
                        title="Move down"
                        className="rounded p-1 text-slate-500 hover:text-slate-200 disabled:opacity-30"
                      >
                        <ArrowDown size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeItem(di, ii)}
                        title="Remove exercise"
                        className="rounded p-1 text-slate-500 hover:text-red-400"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => addItem(di)}
              className="text-sm text-emerald-400 hover:underline"
            >
              + Add exercise
            </button>
          </div>

          <div className="flex gap-3">
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-emerald-500 px-4 py-2 font-semibold text-slate-900 hover:bg-emerald-400 disabled:opacity-50"
            >
              {busy ? "Saving..." : editingId ? "Save changes" : "Create plan"}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={cancelEdit}
                className="rounded-lg border border-slate-600 px-4 py-2 text-sm hover:bg-slate-800"
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      )}

      {plans === null ? (
        <p className="text-slate-400">Loading...</p>
      ) : plans.length === 0 ? (
        canWrite ? (
          <Templates
            heading="No plans yet · Start with a ready-made template"
            busyKey={busyKey}
            onAdd={addTemplate}
            onCustomise={(t) => load(formFromTemplate(t))}
          />
        ) : (
          <p className="text-slate-400">No workout plans yet.</p>
        )
      ) : (
        <>
          <ul className="space-y-3">
            {plans.map((plan) => (
              <RoutineCard
                key={plan.id}
                plan={plan}
                canWrite={canWrite}
                gymName={gymName}
                onEdit={(p) => load(formFromPlan(p), p.id)}
                onToggle={toggleActive}
                onAssign={setAssigning}
              />
            ))}
          </ul>
          {canWrite && (
            <Templates
              heading="Ready-Made Workout Presets"
              busyKey={busyKey}
              onAdd={addTemplate}
              onCustomise={(t) => load(formFromTemplate(t))}
            />
          )}
        </>
      )}

      {assigning && (
        <AssignModal
          plan={assigning}
          onClose={() => setAssigning(null)}
          onDone={() => {
            setAssigning(null);
            setReload((n) => n + 1);
          }}
        />
      )}
    </div>
  );
}