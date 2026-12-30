import type {
  CalendarEntry,
  EntryExercise,
  Exercise,
  SetMode,
  TemplateExercise,
  WorkoutIconKey,
  WorkoutSet,
  WorkoutSnapshot,
  WorkoutTemplate,
} from '../types';

const BASE_TS = 1704067200000;

function slugId(prefix: string, name: string): string {
  return `${prefix}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;
}

export function toDateIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateIso(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDaysIso(iso: string, days: number): string {
  const dt = parseDateIso(iso);
  dt.setDate(dt.getDate() + days);
  return toDateIso(dt);
}

export function isoWeekdayMon0(iso: string): number {
  const d = parseDateIso(iso).getDay();
  return d === 0 ? 6 : d - 1;
}

export function getElapsedMinutes(startedAt: number | null, finishedAt: number | null): number | null {
  if (startedAt == null || finishedAt == null || finishedAt <= startedAt) return null;
  return Math.max(1, Math.round((finishedAt - startedAt) / 60000));
}

export function formatElapsedMinutes(minutes: number | null): string | null {
  if (minutes == null || minutes <= 0) return null;
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

const RAW_EXERCISES: Array<[string, string, string, SetMode, string]> = [
  ['Box Jump', 'Power', 'plyo', 'reps', '3x4 · Rest 60-90s. Max vertical intent; step down gently to keep patellar tendons happy.'],
  ['Rotational Med Ball Side Toss', 'Power', 'plyo', 'reps', '3x5/side · Rest 60s. Drive hips -> trunk -> arm (volleyball spike chain). Alt: Explosive Cable Rotational Chop.'],
  ['Low-Amplitude Pogo Hops', 'Power', 'plyo', 'reps', '3x10 contacts · Rest 60s. Quick, quiet, bouncy ankle contacts for volleyball elasticity.'],
  ['Half-Kneeling OH Med Ball Slam', 'Power', 'plyo', 'reps', '3x5 · Rest 60s. Stop reach comfortably above forehead, slam w/ lats + abs. If Saturday before VB: 2x5.'],
  ['Tempo Seated Leg Press (HSR)', 'Legs', 'strength', 'weight_reps', '3s down, 3s up smooth tempo. Mid-to-high feet for quads + glutes and patellar tendon maintenance.'],
  ['Neutral-Grip DB Bench Press', 'Chest', 'strength', 'weight_reps', 'Palms facing each other, elbows ~35 deg tucked; stop just above chest if shoulder feels stiff.'],
  ['Half-Kneeling Landmine Press', 'Shoulders', 'strength', 'weight_reps', 'Smooth upward reach at top for scapular upward rotation — shoulder-safe overhead strength.'],
  ['Rope Face Pull', 'Back', 'rehab', 'weight_reps', 'Pull toward forehead with thumbs pointing back. Strengthens rear delts and rotator cuff brakes.'],
  ['Cable Tricep Pushdown (Rope)', 'Triceps', 'strength', 'weight_reps', 'Neutral rope grip protects lateral elbow.'],
  ['Tibialis Raise', 'Legs', 'rehab', 'reps', 'Back against wall, heels out, pull toes high toward shins.'],
  ['Single-Leg Calf Raise (Straight-Leg)', 'Calves', 'rehab', 'weight_reps', 'Full stretch at bottom, pause at top. Straight leg targets gastrocnemius.'],
  ['Single-Leg RDL (DB)', 'Glutes', 'strength', 'weight_reps', 'Free or light back-toe kickstand. Hits glutes, hamstrings, desk back, and ankle stability. Use straps if elbow feels tight.'],
  ['Lat Pulldown Machine (Neutral Grip)', 'Back', 'strength', 'weight_reps', 'Ribs down, active shoulders at top (no passive dead hang). Neutral/V-bar grip saves elbow.'],
  ['Row Machine (Chest-Supported)', 'Back', 'strength', 'weight_reps', 'Heavy mid-back/rhomboid builder with zero lower-back strain. Squeeze shoulder blades together.'],
  ['Dead Bug', 'Core', 'bodyweight', 'reps', 'Press lower back flat into floor, move opposite arm/leg slowly.'],
  ['DB Hammer Curl', 'Biceps', 'strength', 'weight_reps', 'Neutral grip builds arms without aggravating tennis elbow.'],
  ['Eccentric DB Wrist Extension', 'Forearms', 'rehab', 'weight_reps', 'Forearm on bench, light 5-12 lbs, 3-4s slow lower for tennis elbow remodeling.'],
  ['Bent-Knee Calf Raise (Soleus)', 'Calves', 'rehab', 'weight_reps', 'Knees bent ~25-30 deg on a step or seated w/ DBs on knees.'],
  ['ATG Split Squat', 'Legs', 'strength', 'weight_reps', 'Deep lunge (start front foot on a plate/step), 3s slow lower, knee over toe — knee maintenance + deep glutes. Alt: Bulgarian Split Squat.'],
  ['30° Incline DB Press (Neutral Grip)', 'Chest', 'strength', 'weight_reps', 'Shallow 30 deg bench + neutral grip keeps stiff shoulder comfortable while building upper chest.'],
  ['Single-Arm Cable Row', 'Back', 'strength', 'weight_reps', 'Brace core against rotation; drive elbow toward hip.'],
  ['Leg Curl Machine', 'Hamstrings', 'strength', 'weight_reps', 'Smooth 2-3s lower. Protects knees and builds jump/sprint posterior chain.'],
  ['Cable Lateral Raise', 'Shoulders', 'strength', 'weight_reps', 'Raise slightly forward (~30 deg) in scapular plane, thumb neutral/up.'],
  ['Cable Pallof Press', 'Core', 'strength', 'weight_reps', 'Press straight out and resist cable rotation for arm-swing trunk stiffness.'],
  ['Hip Thrust (Barbell or DB)', 'Glutes', 'strength', 'weight_reps', 'Heavy peak glute contraction & jump drive, zero knee compression.'],
  ['Neutral-Grip Pull-Up', 'Back', 'bodyweight', 'reps', 'Active shoulders at bottom (no passive dead hang), chest toward bar. Alt: Lat Pulldown Machine.'],
  ['Cable Chest Fly', 'Chest', 'strength', 'weight_reps', 'Stop hands inline with chest — avoid excessive rear-shoulder stretch.'],
  ['Prone Incline Y-T-W Raises', 'Back', 'rehab', 'weight_reps', 'Light 3-8 lb DBs; bulletproofs lower/mid traps for posture & overhead shoulder health.'],
  ['Rope Overhead Tricep Extension', 'Triceps', 'strength', 'weight_reps', 'Neutral grip keeps elbow comfortable. Alt: Incline DB Hammer Curl.'],
  ['Seated Leg Press', 'Legs', 'strength', 'weight_reps', 'Feet shoulder-width, smooth control. Stop with ~3 reps in reserve.'],
  ['Seated Leg Press (High & Wide)', 'Glutes', 'strength', 'weight_reps', 'Feet higher & wider on platform for glutes & hamstrings.'],
  ['Seated Cable Row (Neutral Grip)', 'Back', 'strength', 'weight_reps', 'Sit tall, pull handle to belly button, squeeze shoulder blades together.'],
  ['Machine Chest Press', 'Chest', 'strength', 'weight_reps', 'Set seat so handles align with mid-chest; smooth push.'],
  ['Cable Rear Delt Pull', 'Back', 'strength', 'weight_reps', 'Cable at eye height, pull apart squeezing upper back/rear delts. Alt: Rope Face Pull.'],
  ['Bird-Dog', 'Core', 'bodyweight', 'reps', 'Slow and controlled with flat lower back.'],
  ['Knee Plank', 'Core', 'bodyweight', 'duration', '30s steady brace. Alt: Dead Bug (8/side).'],
  ['Barbell Squat (Rack)', 'Legs', 'strength', 'weight_reps', 'Smooth 2-3s controlled descent (doubles as patellar tendon maintenance). Use a slightly wider bar grip if stiff shoulder dislikes a tight rack position.'],
  ['Barbell Bench Press', 'Chest', 'strength', 'weight_reps', 'Moderate grip, elbows tucked ~45 deg, shoulder blades pinned back and down.'],
  ['Deadlift (Conventional or Trap Bar)', 'Glutes', 'strength', 'weight_reps', 'Crisp reps with zero ugly grinding. Use double-overhand grip + lifting straps if lateral elbow feels tight.'],
  ['Seated Neutral-Grip DB Shoulder Press', 'Shoulders', 'strength', 'weight_reps', 'Bench set ~75-80 deg, palms facing each other, elbows angled ~30 deg forward for clean shoulder clearance.'],
  ['DB Lateral Raise', 'Shoulders', 'strength', 'weight_reps', 'Raise slightly forward (~30 deg) in scapular plane, thumbs neutral/slightly up, stop at shoulder height.'],
  // Common staple gym exercises
  ['Incline Barbell Bench Press', 'Chest', 'strength', 'weight_reps', '30-45 deg bench, elbows tucked ~45 deg, lower smoothly to upper chest.'],
  ['DB Bench Press', 'Chest', 'strength', 'weight_reps', 'Controlled descent with elbows ~45 deg tucked; press smoothly to top.'],
  ['Incline DB Bench Press', 'Chest', 'strength', 'weight_reps', '30-45 deg bench, full stretch at bottom without shoulder pinching.'],
  ['Pec Deck (Machine Fly)', 'Chest', 'strength', 'weight_reps', 'Keep soft elbow bend and stop arms inline with chest.'],
  ['Dips (Chest/Triceps)', 'Chest', 'strength', 'reps', 'Lean slightly forward for chest; stop shoulders at comfortable depth.'],
  ['Push-Up', 'Chest', 'bodyweight', 'reps', 'Body straight, elbows ~45 deg tucked, full range of motion.'],
  ['Pull-Up', 'Back', 'bodyweight', 'reps', 'Overhand grip, pull chest toward bar with controlled descent.'],
  ['Chin-Up', 'Back', 'bodyweight', 'reps', 'Underhand shoulder-width grip, control all the way down.'],
  ['Barbell Row', 'Back', 'strength', 'weight_reps', 'Hinge firmly, keep spine neutral, pull bar toward lower ribs.'],
  ['DB Row (Single-Arm)', 'Back', 'strength', 'weight_reps', 'Brace on bench, pull dumbbell toward hip and squeeze lat.'],
  ['T-Bar Row', 'Back', 'strength', 'weight_reps', 'Keep chest tall, row handles toward sternum without jerking.'],
  ['Straight-Arm Cable Pulldown', 'Back', 'strength', 'weight_reps', 'Arms nearly straight, sweep bar down to thighs using lats.'],
  ['Back Extension', 'Back', 'strength', 'reps', 'Hinge at hips and squeeze glutes/lower back to neutral (no hyperextension).'],
  ['Overhead Press (Barbell)', 'Shoulders', 'strength', 'weight_reps', 'Barbell shoulder press. Brace core and glutes, press bar straight overhead and lock out over ears.'],
  ['DB Shoulder Press', 'Shoulders', 'strength', 'weight_reps', 'Seated or standing, elbows slightly forward (~30 deg) in scapular plane.'],
  ['Machine Shoulder Press', 'Shoulders', 'strength', 'weight_reps', 'Adjust seat so handles start near ear height; smooth press overhead.'],
  ['Arnold Press', 'Shoulders', 'strength', 'weight_reps', 'Start palms facing you, smoothly rotate palms forward as you press up.'],
  ['Rear Delt Fly (DB or Machine)', 'Shoulders', 'strength', 'weight_reps', 'Sweep arms wide leading with elbows to isolate rear delts.'],
  ['Cable Front Raise', 'Shoulders', 'strength', 'weight_reps', 'Raise straight ahead to shoulder height with light controlled weight.'],
  ['DB Shrugs', 'Shoulders', 'strength', 'weight_reps', 'Lift shoulders straight up toward ears, pause briefly, lower slowly.'],
  ['Front Squat', 'Legs', 'strength', 'weight_reps', 'Keep elbows high and torso upright; smooth controlled depth.'],
  ['Bulgarian Split Squat', 'Legs', 'strength', 'weight_reps', 'Rear foot elevated, hinge slightly forward, lower knee smoothly.'],
  ['Goblet Squat', 'Legs', 'strength', 'weight_reps', 'Hold dumbbell close to chest, sit between hips with upright torso.'],
  ['Hack Squat', 'Legs', 'strength', 'weight_reps', 'Keep lower back glued to pad; control full knee bend.'],
  ['Leg Extension Machine', 'Legs', 'strength', 'weight_reps', 'Pause briefly at top squeeze, lower slowly for 2 seconds.'],
  ['Walking Lunges', 'Legs', 'strength', 'weight_reps', 'Controlled step length, drive smoothly through front heel.'],
  ['Romanian Deadlift (Barbell)', 'Legs', 'strength', 'weight_reps', 'Soft knees, push hips back keeping bar close to legs until hamstring stretch.'],
  ['Cable Kickback', 'Glutes', 'strength', 'weight_reps', 'Brace torso upright, extend leg straight back squeezing glute at top.'],
  ['Hip Abduction Machine', 'Glutes', 'strength', 'weight_reps', 'Push knees outward smoothly and control the return.'],
  ['Seated Calf Raise', 'Calves', 'strength', 'weight_reps', 'Full stretch at bottom, pause 1 second at top.'],
  ['Standing Calf Raise', 'Calves', 'strength', 'weight_reps', 'Keep knees softly straight, slow full range stretch.'],
  ['Barbell Curl', 'Biceps', 'strength', 'weight_reps', 'Keep elbows pinned by ribs; avoid swinging torso.'],
  ['EZ-Bar Curl', 'Biceps', 'strength', 'weight_reps', 'Angled grip eases wrist strain; smooth squeeze at top.'],
  ['DB Bicep Curl', 'Biceps', 'strength', 'weight_reps', 'Alternating or together, full stretch at bottom without swinging.'],
  ['Incline DB Curl', 'Biceps', 'strength', 'weight_reps', 'Seated on ~45-60 deg bench for deep bicep stretch.'],
  ['Preacher Curl', 'Biceps', 'strength', 'weight_reps', 'Keep upper arms flat on pad; control bottom stretch.'],
  ['Cable Bicep Curl', 'Biceps', 'strength', 'weight_reps', 'Constant tension through full curl range.'],
  ['Skull Crushers (EZ-Bar)', 'Triceps', 'strength', 'weight_reps', 'Lower bar slowly behind forehead keeping upper arms still.'],
  ['Close-Grip Bench Press', 'Triceps', 'strength', 'weight_reps', 'Hands shoulder-width, elbows tucked tight to target triceps.'],
  ['Tricep Dips (Machine)', 'Triceps', 'strength', 'weight_reps', 'Torso upright, push straight down locking out gently.'],
  ['Single-Arm Cable Tricep Extension', 'Triceps', 'strength', 'weight_reps', 'Pin elbow to side and fully extend arm with steady control.'],
  ['Plank', 'Core', 'bodyweight', 'duration', 'Brace abs and glutes in a straight line without sagging hips.'],
  ['Hanging Leg Raise', 'Core', 'bodyweight', 'reps', 'Curl pelvis slightly upward at top without swinging.'],
  ['Cable Crunch', 'Core', 'strength', 'weight_reps', 'Kneel under rope, round upper spine down toward hips.'],
  ['Ab Wheel Rollout', 'Core', 'bodyweight', 'reps', 'Keep ribs tucked and glutes tight; roll only as far as lower back stays flat.'],
];

const RAW_TEMPLATES: Array<{
  key: string;
  owner: 'me' | 'her';
  name: string;
  icon: WorkoutIconKey;
  color: string;
  tint: string;
  weekday: number | null;
  sort: number;
  desc: string;
  items: Array<[string, number, string, string | null]>;
}> = [
  {
    key: 'push', owner: 'me', name: 'Power + Push', icon: 'bolt', color: '#C83E2B', tint: '#F7E3DF', weekday: 0, sort: 1,
    desc: '~44 min · 3m warm-up: backward walk + shoulder/band prep. Squat, Bench & DB Lateral Raise.',
    items: [
      ['Box Jump', 3, '4', 'Step down gently · 60-90s rest'],
      ['Barbell Squat (Rack)', 3, '6-8', 'A1 · 2-3s controlled descent'],
      ['Barbell Bench Press', 3, '6-8', 'A2 · Elbows ~45 deg tucked'],
      ['DB Lateral Raise', 3, '12-15', 'B1 · Slight forward angle, stop at shoulder height'],
      ['Rope Face Pull', 3, '15', 'B2 · Rear delts & rotator cuff'],
      ['Single-Leg Calf Raise (Straight-Leg)', 3, '15/leg', 'Ankles + vertical jump'],
      ['Tibialis Raise', 3, '15-20', 'Optional · Pair w/ calves or skip if rushed'],
    ],
  },
  {
    key: 'pull', owner: 'me', name: 'Pull + Speed', icon: 'pull', color: '#245B7A', tint: '#DFECF2', weekday: 1, sort: 2,
    desc: '~43 min · 3m warm-up: T-spine open-books + band pull-aparts. Deadlift, Back & Elbow.',
    items: [
      ['Rotational Med Ball Side Toss', 3, '5/side', 'Hips -> trunk -> arm · 60s rest'],
      ['Deadlift (Conventional or Trap Bar)', 3, '5-6', 'A1 · Crisp reps; straps if elbow tight'],
      ['Lat Pulldown Machine (Neutral Grip)', 3, '8-10', 'A2 · Ribs down, active shoulders'],
      ['Row Machine (Chest-Supported)', 3, '10-12', 'B1 · Mid-back & desk posture'],
      ['DB Hammer Curl', 3, '10-12', 'B2 · Neutral grip, elbow-safe'],
      ['Eccentric DB Wrist Extension', 3, '12-15', '5-12 lbs · 3-4s slow lower · Tennis elbow shield'],
      ['Single-Leg Calf Raise (Straight-Leg)', 2, '15/leg', 'Optional · Skip if short on time'],
    ],
  },
  {
    key: 'legs', owner: 'me', name: 'Legs + Upper', icon: 'leg', color: '#2A6F55', tint: '#DFF0E8', weekday: 3, sort: 3,
    desc: '~42 min · 3m warm-up: backward walk + shoulder/band prep. Split Squat, DB OHP & Back.',
    items: [
      ['Low-Amplitude Pogo Hops', 3, '10', 'Quick quiet contacts · 60s rest'],
      ['ATG Split Squat', 3, '8-10/leg', 'A1 · 3s lower · Alt: Bulgarian'],
      ['Seated Neutral-Grip DB Shoulder Press', 3, '8-10', 'A2 · ~75-80 deg bench, palms in'],
      ['Row Machine (Chest-Supported)', 3, '10-12', 'B1 · Mid-back & posture'],
      ['Leg Curl Machine', 3, '10-12', 'B2 · Smooth 2-3s lower'],
      ['DB Lateral Raise', 3, '12-15', 'Slight forward angle, stop at shoulder height'],
      ['Rope Face Pull', 2, '15', 'Optional · Posture & shoulder health'],
    ],
  },
  {
    key: 'glutes', owner: 'me', name: 'Glutes + Back', icon: 'barbell', color: '#48426D', tint: '#E6E4F2', weekday: 4, sort: 4,
    desc: '~42 min · 3m warm-up: couch stretch + band pull-aparts. Hip Thrust, Back & Bench.',
    items: [
      ['Half-Kneeling OH Med Ball Slam', 3, '5', 'Rest 60s · If Sat: 2x5'],
      ['Hip Thrust (Barbell or DB)', 3, '10-12', 'A1 · Heavy glutes · If Sat: 2 sets'],
      ['Lat Pulldown Machine (Neutral Grip)', 3, '8-10', 'A2 · Alt: Neutral-Grip Pull-Up'],
      ['Barbell Bench Press', 3, '8-10', 'B1 · Smooth volume · Alt: 30 deg Incline DB Press'],
      ['Cable Tricep Pushdown (Rope)', 3, '10-12', 'B2 · Neutral rope grip'],
      ['Tibialis Raise', 3, '15-20', 'Knee & ankle shin balance'],
      ['Eccentric DB Wrist Extension', 3, '12-15', 'Optional · Keep during flare-ups, skip when 100%'],
    ],
  },
  {
    key: 'her-full', owner: 'her', name: 'Full Body', icon: 'star', color: '#B8425E', tint: '#F6E2E7', weekday: null, sort: 10,
    desc: '~28 min · 100% machines & cables. 3m walk before, 10-15m after.',
    items: [
      ['Seated Leg Press', 3, '10-12', 'A1 · Smooth control'],
      ['Seated Cable Row (Neutral Grip)', 3, '10-12', 'A2 · Back focus #1 · 60s rest'],
      ['Machine Chest Press', 2, '10-12', 'B1 · Mid-chest height'],
      ['Lat Pulldown Machine (Neutral Grip)', 3, '10-12', 'B2 · Back focus #2 · 60s rest'],
      ['Rope Face Pull', 2, '12-15', 'Posture & upper back · Then 10-15m walk'],
    ],
  },
  {
    key: 'her-glutes', owner: 'her', name: 'Glutes + Posture', icon: 'kettlebell', color: '#B8425E', tint: '#F6E2E7', weekday: null, sort: 11,
    desc: '~28 min · Machine-first glutes & upper back. 3m walk before, 10-15m after.',
    items: [
      ['Seated Leg Press (High & Wide)', 3, '10-12', 'A1 · Glute/hamstring bias'],
      ['Row Machine (Chest-Supported)', 3, '10-12', 'A2 · Back focus #1 · 60s rest'],
      ['Leg Curl Machine', 2, '10-12', 'B1 · Smooth 2s lower'],
      ['Single-Arm Cable Row', 3, '10-12/arm', 'B2 · Back focus #2 · 60s rest'],
      ['Cable Rear Delt Pull', 2, '12-15', 'Alt: Rope Face Pull · Then 10-15m walk'],
    ],
  },
  {
    key: 'her-express', owner: 'her', name: 'Express Back', icon: 'dial20', color: '#B8425E', tint: '#F6E2E7', weekday: null, sort: 12,
    desc: '~20 min · 3 quick rounds, then treadmill.',
    items: [
      ['Seated Leg Press', 3, '12', null],
      ['Seated Cable Row (Neutral Grip)', 3, '12', null],
      ['Lat Pulldown Machine (Neutral Grip)', 3, '12', null],
      ['Rope Face Pull', 3, '12', null],
    ],
  },
];

/** Builds a pure fake-data demo snapshot anchored around today (zero real user data). */
export function buildDemoSnapshot(): WorkoutSnapshot {
  const exercises: Exercise[] = RAW_EXERCISES.map(([name, muscle_group, category, set_mode, description]) => ({
    id: slugId('demo-ex', name),
    name,
    muscle_group,
    category,
    description,
    set_mode,
    updated_at: BASE_TS,
    deleted_at: null,
  }));
  const exByName = new Map(exercises.map((e) => [e.name, e]));

  const templates: WorkoutTemplate[] = [];
  const template_exercises: TemplateExercise[] = [];

  for (const raw of RAW_TEMPLATES) {
    const tplId = `demo-tpl-${raw.key}`;
    templates.push({
      id: tplId,
      owner: raw.owner,
      name: raw.name,
      icon: raw.icon,
      color_hex: raw.color,
      tint_hex: raw.tint,
      default_weekday: raw.weekday,
      sort_order: raw.sort,
      description: raw.desc,
      updated_at: BASE_TS,
      deleted_at: null,
    });
    raw.items.forEach(([exName, sets, target_reps, notes], idx) => {
      const ex = exByName.get(exName);
      if (!ex) return;
      template_exercises.push({
        id: `demo-te-${raw.key}-${idx}`,
        template_id: tplId,
        exercise_id: ex.id,
        order_index: idx,
        default_sets: sets,
        target_reps,
        notes,
        updated_at: BASE_TS,
        deleted_at: null,
      });
    });
  }

  const todayIso = toDateIso(new Date());
  const calendar_entries: CalendarEntry[] = [];
  const entry_exercises: EntryExercise[] = [];
  const sets: WorkoutSet[] = [];

  const tplByWeekday = new Map<number, WorkoutTemplate>();
  templates.forEach((t) => {
    if (t.owner === 'me' && t.default_weekday !== null) tplByWeekday.set(t.default_weekday, t);
  });

  const sampleWeights: Record<string, number> = {
    'Tempo Seated Leg Press (HSR)': 180,
    'Neutral-Grip DB Bench Press': 50,
    'Half-Kneeling Landmine Press': 45,
    'Rope Face Pull': 35,
    'Single-Leg RDL (DB)': 30,
    'Lat Pulldown Machine (Neutral Grip)': 110,
    'Row Machine (Chest-Supported)': 95,
    'ATG Split Squat': 25,
    '30° Incline DB Press (Neutral Grip)': 55,
    'Single-Arm Cable Row': 45,
    'Leg Curl Machine': 85,
    'Hip Thrust (Barbell or DB)': 155,
    'Cable Chest Fly': 30,
    'Seated Leg Press': 70,
    'Seated Cable Row (Neutral Grip)': 55,
    'Machine Chest Press': 40,
    'Barbell Squat (Rack)': 155,
    'Barbell Bench Press': 135,
    'Deadlift (Conventional or Trap Bar)': 185,
    'Seated Neutral-Grip DB Shoulder Press': 35,
    'DB Lateral Raise': 15,
  };

  // Populate 2 weeks back and 3 weeks forward for realistic demo calendar
  for (let offset = -14; offset <= 21; offset++) {
    const dateIso = addDaysIso(todayIso, offset);
    const wd = isoWeekdayMon0(dateIso);
    const tpl = tplByWeekday.get(wd);
    if (tpl) {
      const done = offset < 0;
      const entryId = `demo-entry-me-${dateIso}`;
      calendar_entries.push({
        id: entryId,
        owner: 'me',
        date_iso: dateIso,
        template_id: tpl.id,
        title: tpl.name,
        icon: tpl.icon,
        color_hex: tpl.color_hex,
        tint_hex: tpl.tint_hex,
        status: done ? 'done' : 'planned',
        started_at: done ? Date.now() + offset * 86400000 : null,
        finished_at: done ? Date.now() + offset * 86400000 + 3240000 : null,
        notes: null,
        updated_at: BASE_TS,
        deleted_at: null,
      });

      const items = template_exercises
        .filter((te) => te.template_id === tpl.id)
        .sort((a, b) => a.order_index - b.order_index);

      items.forEach((te, idx) => {
        const ex = exercises.find((e) => e.id === te.exercise_id);
        if (!ex) return;
        const eeId = `demo-ee-${entryId}-${idx}`;
        entry_exercises.push({
          id: eeId,
          entry_id: entryId,
          exercise_id: ex.id,
          exercise_name: ex.name,
          muscle_group: ex.muscle_group,
          order_index: idx,
          notes: te.notes,
          updated_at: BASE_TS,
          deleted_at: null,
        });
        for (let s = 1; s <= te.default_sets; s++) {
          const w = ex.set_mode === 'weight_reps' ? (sampleWeights[ex.name] ?? 25) : null;
          sets.push({
            id: `demo-set-${eeId}-${s}`,
            entry_exercise_id: eeId,
            set_number: s,
            weight_lbs: w,
            reps: ex.set_mode === 'duration' ? null : 10,
            duration_sec: ex.set_mode === 'duration' ? 180 : null,
            completed: done,
            updated_at: BASE_TS,
            deleted_at: null,
          });
        }
      });
    }

    // Add 3 sporadic past girlfriend drop-ins (never pre-scheduled in future!)
    if (offset === -11 || offset === -6 || offset === -2) {
      const herTpl =
        offset === -11
          ? templates.find((t) => t.id === 'demo-tpl-her-full')!
          : offset === -6
            ? templates.find((t) => t.id === 'demo-tpl-her-glutes')!
            : templates.find((t) => t.id === 'demo-tpl-her-express')!;
      const entryId = `demo-entry-her-${dateIso}`;
      calendar_entries.push({
        id: entryId,
        owner: 'her',
        date_iso: dateIso,
        template_id: herTpl.id,
        title: herTpl.name,
        icon: herTpl.icon,
        color_hex: herTpl.color_hex,
        tint_hex: herTpl.tint_hex,
        status: 'done',
        started_at: Date.now() + offset * 86400000,
        finished_at: Date.now() + offset * 86400000 + 2100000,
        notes: null,
        updated_at: BASE_TS,
        deleted_at: null,
      });

      const items = template_exercises
        .filter((te) => te.template_id === herTpl.id)
        .sort((a, b) => a.order_index - b.order_index);
      items.forEach((te, idx) => {
        const ex = exercises.find((e) => e.id === te.exercise_id);
        if (!ex) return;
        const eeId = `demo-ee-${entryId}-${idx}`;
        entry_exercises.push({
          id: eeId,
          entry_id: entryId,
          exercise_id: ex.id,
          exercise_name: ex.name,
          muscle_group: ex.muscle_group,
          order_index: idx,
          notes: te.notes,
          updated_at: BASE_TS,
          deleted_at: null,
        });
        for (let s = 1; s <= te.default_sets; s++) {
          sets.push({
            id: `demo-set-${eeId}-${s}`,
            entry_exercise_id: eeId,
            set_number: s,
            weight_lbs: ex.set_mode === 'weight_reps' ? (sampleWeights[ex.name] ?? 25) : null,
            reps: ex.set_mode === 'duration' ? null : 12,
            duration_sec: ex.set_mode === 'duration' ? 180 : null,
            completed: true,
            updated_at: BASE_TS,
            deleted_at: null,
          });
        }
      });
    }
  }

  return { exercises, templates, template_exercises, calendar_entries, entry_exercises, sets };
}
