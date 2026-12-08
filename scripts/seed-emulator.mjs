/**
 * Seeds the local Firebase Auth + Firestore Emulators with a complete sample household.
 * Usage:
 *   npm run emulators   (in terminal 1)
 *   npm run seed        (in terminal 2)
 */

const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'demo-kiddodo';
const AUTH_URL = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1';
const FS_URL = `http://127.0.0.1:8080/v1/projects/${PROJECT_ID}/databases/(default)/documents`;

function toFirestoreValue(val) {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (typeof val === 'string') return { stringValue: val };
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map(toFirestoreValue) } };
  }
  if (typeof val === 'object') {
    const fields = {};
    for (const [k, v] of Object.entries(val)) {
      fields[k] = toFirestoreValue(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

async function putDoc(path, data) {
  const fields = {};
  for (const [k, v] of Object.entries(data)) {
    fields[k] = toFirestoreValue(v);
  }
  const res = await fetch(`${FS_URL}/${path}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer owner',
    },
    body: JSON.stringify({ fields }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Failed to write ${path}: ${res.status} ${body}`);
  }
}

async function ensureEmulatorUser(email, displayName) {
  // Check if user already exists via lookup
  const lookupRes = await fetch(`${AUTH_URL}/projects/${PROJECT_ID}/accounts:lookup?key=demo`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer owner',
    },
    body: JSON.stringify({ email: [email] }),
  });
  if (lookupRes.ok) {
    const data = await lookupRes.json();
    if (data.users && data.users.length > 0) {
      return data.users[0].localId;
    }
  }

  // Create user via signUp
  const createRes = await fetch(`${AUTH_URL}/accounts:signUp?key=demo`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email,
      password: 'kiddodo-demo',
      displayName,
      returnSecureToken: true,
    }),
  });
  if (!createRes.ok) {
    const txt = await createRes.text();
    throw new Error(`Failed creating auth user ${email}: ${txt}`);
  }
  const created = await createRes.json();
  return created.localId;
}

function dateOffset(deltaDays) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

async function main() {
  console.log(`Seeding Firebase Emulators for project "${PROJECT_ID}"...`);
  const now = Date.now();
  const hid = 'demo-family';

  const parent1Uid = await ensureEmulatorUser('parent1@kiddodo.local', 'Alex');
  const parent2Uid = await ensureEmulatorUser('parent2@kiddodo.local', 'Dana');
  const danielUid = await ensureEmulatorUser('daniel@kiddodo.local', 'Daniel');
  const mayaUid = await ensureEmulatorUser('maya@kiddodo.local', 'Maya');

  // 1. System Admin registry
  await putDoc('systemAdmins/parent1@kiddodo.local', {
    email: 'parent1@kiddodo.local',
    createdAt: now,
  });

  // 2. Household
  await putDoc(`households/${hid}`, {
    id: hid,
    name: 'The Family',
    defaultLang: 'en',
    workweekDays: [0, 1, 2, 3, 4],
    timezone: 'Asia/Jerusalem',
    difficultyCooldownLimits: { easy: 2, medium: 3, hard: 0 },
    createdByUid: parent1Uid,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  });

  // 3. User profiles
  const profiles = [
    {
      uid: parent1Uid,
      email: 'parent1@kiddodo.local',
      displayName: 'Alex',
      avatarId: 'owl',
      preferredLang: 'en',
      isSystemAdmin: true,
      householdId: hid,
      role: 'home_manager',
    },
    {
      uid: parent2Uid,
      email: 'parent2@kiddodo.local',
      displayName: 'Dana',
      avatarId: 'sun',
      preferredLang: 'he',
      isSystemAdmin: false,
      householdId: hid,
      role: 'home_manager',
    },
    {
      uid: danielUid,
      email: 'daniel@kiddodo.local',
      displayName: 'Daniel',
      avatarId: 'dino',
      preferredLang: 'en',
      isSystemAdmin: false,
      householdId: hid,
      role: 'kid',
    },
    {
      uid: mayaUid,
      email: 'maya@kiddodo.local',
      displayName: 'Maya',
      avatarId: 'cat',
      preferredLang: 'en',
      isSystemAdmin: false,
      householdId: hid,
      role: 'kid',
    },
  ];

  for (const p of profiles) {
    await putDoc(`users/${p.uid}`, {
      ...p,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });
  }

  // 4. Categories (2 General, 2 Personal 1-Kid)
  const categories = [
    {
      id: 'cat-chores',
      name: 'Household Chores',
      color: 'teal',
      icon: 'home',
      assignedKidId: null,
      sortOrder: 1,
    },
    {
      id: 'cat-kitchen',
      name: 'Kitchen Helpers',
      color: 'orange',
      icon: 'utensils',
      assignedKidId: null,
      sortOrder: 2,
    },
    {
      id: 'cat-daniel',
      name: "Daniel's Routine",
      color: 'blue',
      icon: 'book-open',
      assignedKidId: danielUid,
      sortOrder: 3,
    },
    {
      id: 'cat-maya',
      name: "Maya's Routine",
      color: 'pink',
      icon: 'sparkles',
      assignedKidId: mayaUid,
      sortOrder: 4,
    },
  ];

  for (const c of categories) {
    await putDoc(`households/${hid}/categories/${c.id}`, {
      ...c,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });
  }

  // 5. Task templates
  const activeFrom = dateOffset(-14);
  const today = dateOffset(0);

  const tasks = [
    {
      id: 'task-dishwasher',
      title: 'Empty the dishwasher',
      description: 'Put away clean plates and cups.',
      categoryId: 'cat-kitchen',
      difficulty: 'hard',
      recurrence: { type: 'daily' },
      activeFrom,
      sortOrder: 1,
    },
    {
      id: 'task-dog',
      title: 'Feed the dog',
      description: 'Fresh water bowl + 1 scoop of food.',
      categoryId: 'cat-chores',
      difficulty: 'easy',
      recurrence: { type: 'daily' },
      activeFrom,
      sortOrder: 2,
    },
    {
      id: 'task-trash',
      title: 'Take out recycling',
      description: 'Blue bin by the front door.',
      categoryId: 'cat-chores',
      difficulty: 'medium',
      recurrence: { type: 'days_of_week', days: [0, 3] },
      activeFrom,
      sortOrder: 3,
    },
    {
      id: 'task-daniel-bed',
      title: 'Make my bed',
      description: 'Pull up the blanket and pillow.',
      categoryId: 'cat-daniel',
      recurrence: { type: 'daily' },
      activeFrom,
      sortOrder: 4,
    },
    {
      id: 'task-daniel-hw',
      title: 'Homework & reading (20 min)',
      description: 'Finish school worksheet before screen time.',
      categoryId: 'cat-daniel',
      recurrence: { type: 'weekdays' },
      activeFrom,
      sortOrder: 5,
    },
    {
      id: 'task-maya-bed',
      title: 'Make my bed & tidy desk',
      description: '',
      categoryId: 'cat-maya',
      recurrence: { type: 'daily' },
      activeFrom,
      sortOrder: 6,
    },
    {
      id: 'task-maya-piano',
      title: 'Practice piano (15 min)',
      description: 'Warmup scales + new song.',
      categoryId: 'cat-maya',
      recurrence: { type: 'weekdays' },
      activeFrom,
      sortOrder: 7,
    },
    {
      id: 'task-special-today',
      title: 'Pack backpack for tomorrow',
      description: 'Water bottle and gym shoes.',
      categoryId: 'cat-daniel',
      recurrence: { type: 'one_time', date: today },
      activeFrom,
      sortOrder: 8,
    },
  ];

  for (const t of tasks) {
    await putDoc(`households/${hid}/taskTemplates/${t.id}`, {
      ...t,
      createdByUid: parent1Uid,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });
  }

  // 6. Seed 6 days of past completions + 1 today completion
  for (let offset = -6; offset <= -1; offset++) {
    const d = dateOffset(offset);
    await putDoc(`households/${hid}/taskCompletions/${d}_task-daniel-bed`, {
      id: `${d}_task-daniel-bed`,
      taskId: 'task-daniel-bed',
      categoryId: 'cat-daniel',
      assignedKidId: danielUid,
      date: d,
      status: 'completed',
      completedByUid: danielUid,
      markedByUid: danielUid,
      completedAt: now + offset * 86_400_000,
      undoneAt: null,
      undoneByUid: null,
    });
    await putDoc(`households/${hid}/taskCompletions/${d}_task-maya-bed`, {
      id: `${d}_task-maya-bed`,
      taskId: 'task-maya-bed',
      categoryId: 'cat-maya',
      assignedKidId: mayaUid,
      date: d,
      status: 'completed',
      completedByUid: mayaUid,
      markedByUid: mayaUid,
      completedAt: now + offset * 86_400_000,
      undoneAt: null,
      undoneByUid: null,
    });
    const genCompleter = offset % 2 === 0 ? danielUid : mayaUid;
    await putDoc(`households/${hid}/taskCompletions/${d}_task-dog`, {
      id: `${d}_task-dog`,
      taskId: 'task-dog',
      categoryId: 'cat-chores',
      assignedKidId: null,
      difficulty: 'easy',
      date: d,
      status: 'completed',
      completedByUid: genCompleter,
      markedByUid: genCompleter,
      completedAt: now + offset * 86_400_000,
      undoneAt: null,
      undoneByUid: null,
    });
  }

  // Today: Maya already made her bed + left a comment
  await putDoc(`households/${hid}/taskCompletions/${today}_task-maya-bed`, {
    id: `${today}_task-maya-bed`,
    taskId: 'task-maya-bed',
    categoryId: 'cat-maya',
    assignedKidId: mayaUid,
    date: today,
    status: 'completed',
    completedByUid: mayaUid,
    markedByUid: mayaUid,
    completedAt: now,
    undoneAt: null,
    undoneByUid: null,
  });

  await putDoc(`households/${hid}/taskComments/seed-comment-1`, {
    taskId: 'task-dog',
    date: today,
    authorUid: parent1Uid,
    authorName: 'Alex',
    authorAvatarId: 'owl',
    text: 'Remember to rinse the water bowl first!',
    createdAt: now - 3600_000,
    deletedAt: null,
  });

  await putDoc(`households/${hid}/auditLogs/seed-log-1`, {
    action: 'household_created',
    actorUid: parent1Uid,
    actorName: 'Alex',
    targetType: 'household',
    targetId: hid,
    metadata: { name: 'The Family' },
    createdAt: now - 7200_000,
  });

  console.log('Seed completed! Test accounts:');
  console.log('  parent1@kiddodo.local (System Admin + Home Manager)');
  console.log('  parent2@kiddodo.local (Home Manager)');
  console.log('  daniel@kiddodo.local  (Kid)');
  console.log('  maya@kiddodo.local    (Kid)');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
