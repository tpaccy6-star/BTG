import { Op } from 'sequelize';
import sequelize from '../database.js';
import { Cohort, Notification, ProgramFriendlyWeek, User } from '../models.js';

let schedulerInterval = null;
let isGenerating = false;

export function getCurrentWeekMonday(referenceDate = new Date()) {
  const d = new Date(referenceDate);
  // Use UTC date to avoid timezone shifts around midnight
  const day = d.getUTCDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + diffToMonday);
  return d.toISOString().slice(0, 10);
}

export function friendlyPairKey(a, b) {
  return [String(a), String(b)].sort().join(':');
}

export function buildCircleMethodRounds(members) {
  const list = [...members].sort((a, b) => String(a.id).localeCompare(String(b.id)));
  if (list.length < 2) return [];
  const items = list.length % 2 === 1 ? [...list, null] : [...list];
  const n = items.length;
  const fixed = items[0];
  const rotating = items.slice(1);
  const rounds = [];

  for (let r = 0; r < n - 1; r += 1) {
    const order = [fixed, ...rotating];
    const pairs = [];
    let byeScholar = null;
    for (let i = 0; i < n / 2; i += 1) {
      const first = order[i];
      const second = order[n - 1 - i];
      if (!first || !second) {
        byeScholar = first || second || null;
      } else {
        pairs.push([first, second]);
      }
    }
    rounds.push({ round: r + 1, pairs, byeScholar });
    rotating.unshift(rotating.pop());
  }
  return rounds;
}

export function findMaxEligibleMatching(members, eligibleKeys) {
  const n = members.length;
  const maxPossible = Math.floor(n / 2);
  let bestPairs = [];

  const sorted = [...members].sort((a, b) => {
    const degA = members.filter((m) => m.id !== a.id && eligibleKeys.has(friendlyPairKey(a.id, m.id))).length;
    const degB = members.filter((m) => m.id !== b.id && eligibleKeys.has(friendlyPairKey(b.id, m.id))).length;
    return degA - degB;
  });

  const used = new Array(n).fill(false);
  const current = [];
  let steps = 0;
  const MAX_STEPS = 40000;

  function backtrack(startIdx) {
    if (steps > MAX_STEPS || bestPairs.length === maxPossible) return;
    steps += 1;

    let first = startIdx;
    while (first < n && used[first]) first += 1;
    if (first >= n) {
      if (current.length > bestPairs.length) bestPairs = [...current];
      return;
    }

    const remaining = used.slice(first).filter((u) => !u).length;
    if (current.length + Math.floor(remaining / 2) <= bestPairs.length) return;

    used[first] = true;
    for (let second = first + 1; second < n; second += 1) {
      if (used[second]) continue;
      if (!eligibleKeys.has(friendlyPairKey(sorted[first].id, sorted[second].id))) continue;
      used[second] = true;
      current.push([sorted[first], sorted[second]]);
      backtrack(first + 1);
      current.pop();
      used[second] = false;
      if (bestPairs.length === maxPossible) break;
    }
    used[first] = false;

    if (bestPairs.length < maxPossible) {
      used[first] = true;
      backtrack(first + 1);
      used[first] = false;
    }
  }

  backtrack(0);

  const matchedIds = new Set(bestPairs.flatMap(([a, b]) => [a.id, b.id]));
  const unmatched = members.filter((m) => !matchedIds.has(m.id));
  return { pairs: bestPairs, byeScholar: unmatched[0] || null };
}

export function computeCohortCycleStats(members, historyCounts) {
  const n = members.length;
  const totalPossiblePairs = (n * (n - 1)) / 2;
  if (totalPossiblePairs === 0) {
    return { minCount: 0, cycle: 1, completedInCycle: 0, totalPossiblePairs: 0, eligibleKeys: new Set() };
  }
  let minCount = Infinity;
  const allKeys = [];
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      const key = friendlyPairKey(members[i].id, members[j].id);
      const count = historyCounts.get(key) || 0;
      allKeys.push([key, count]);
      if (count < minCount) minCount = count;
    }
  }
  const eligibleKeys = new Set();
  let completedInCycle = 0;
  allKeys.forEach(([key, count]) => {
    if (count === minCount) eligibleKeys.add(key);
    else completedInCycle += 1;
  });
  return {
    minCount,
    cycle: minCount + 1,
    completedInCycle,
    totalPossiblePairs,
    eligibleKeys
  };
}

/**
 * Ensures every cohort with >= 2 scholars has Confirmed Friendly Week pairings for the target week.
 * Idempotent: skips any cohort that already has active pairings for `weekStart`.
 */
export async function ensureWeeklyFriendlyWeekPairings({
  weekStart = getCurrentWeekMonday(),
  cohortId = null,
  focus = 'all'
} = {}) {
  if (isGenerating) {
    return { week_start: weekStart, created_count: 0, skipped: true, cohorts: [] };
  }
  isGenerating = true;
  try {
    const where = { role: 'scholar' };
    if (cohortId !== undefined && cohortId !== null && cohortId !== '') {
      where.cohortId = Number(cohortId);
    }

    const scholars = await User.findAll({
      where,
      attributes: ['id', 'name', 'cohortId'],
      include: [{ model: Cohort, as: 'cohort', attributes: ['id', 'name'], required: false }],
      order: [['id', 'ASC']]
    });

    if (scholars.length < 2) {
      return { week_start: weekStart, created_count: 0, cohorts: [] };
    }

    const cohortGroups = new Map();
    scholars.forEach((scholar) => {
      const groupKey = scholar.cohortId == null ? 'unassigned' : String(scholar.cohortId);
      if (!cohortGroups.has(groupKey)) {
        cohortGroups.set(groupKey, {
          cohortId: scholar.cohortId ?? null,
          cohortName: scholar.cohort?.name || 'Unassigned Cohort',
          members: []
        });
      }
      cohortGroups.get(groupKey).members.push(scholar);
    });

    const history = await ProgramFriendlyWeek.findAll({
      where: { status: { [Op.ne]: 'Cancelled' } },
      attributes: ['beneficiaryOneId', 'beneficiaryTwoId', 'weekStart']
    });

    const historyCounts = new Map();
    const pairedThisWeekScholarIds = new Set();
    history.forEach(({ beneficiaryOneId, beneficiaryTwoId, weekStart: ws }) => {
      const key = friendlyPairKey(beneficiaryOneId, beneficiaryTwoId);
      historyCounts.set(key, (historyCounts.get(key) || 0) + 1);
      if (ws === weekStart) {
        pairedThisWeekScholarIds.add(beneficiaryOneId);
        pairedThisWeekScholarIds.add(beneficiaryTwoId);
      }
    });

    const focusLabel =
      {
        academic: 'peer study and revision',
        leadership: 'leadership reflection',
        sisterhood: 'wellbeing and sisterhood',
        accountability: 'goal setting and accountability'
      }[focus] || 'weekly peer support';

    const toCreate = [];
    const cohortSummaries = [];

    for (const group of cohortGroups.values()) {
      if (group.members.length < 2) continue;

      // Skip cohort if it already has automatic/active pairings for this week
      const alreadyHasWeek = group.members.some((m) => pairedThisWeekScholarIds.has(m.id));
      if (alreadyHasWeek) continue;

      const cycleStats = computeCohortCycleStats(group.members, historyCounts);
      const circleRounds = buildCircleMethodRounds(group.members);

      let chosen = circleRounds.find(
        (round) =>
          round.pairs.length > 0 &&
          round.pairs.every(([a, b]) => cycleStats.eligibleKeys.has(friendlyPairKey(a.id, b.id)))
      );

      if (!chosen) {
        chosen = findMaxEligibleMatching(group.members, cycleStats.eligibleKeys);
      }

      if (!chosen.pairs.length) continue;

      chosen.pairs.forEach(([first, second]) => {
        toCreate.push({
          beneficiaryOneId: first.id,
          beneficiaryTwoId: second.id,
          beneficiaryOneName: first.name,
          beneficiaryTwoName: second.name,
          weekStart,
          status: 'Confirmed',
          notes: `[${group.cohortName} · Cycle ${cycleStats.cycle} · Auto Weekly] ${first.name} and ${second.name} are paired for a ${focusLabel} check-in.`
        });
      });

      cohortSummaries.push({
        cohort_id: group.cohortId,
        cohort_name: group.cohortName,
        cycle: cycleStats.cycle,
        pairs_generated: chosen.pairs.length,
        completed_pairs_after: cycleStats.completedInCycle + chosen.pairs.length,
        total_possible_pairs: cycleStats.totalPossiblePairs,
        bye_scholar: chosen.byeScholar ? chosen.byeScholar.name : null
      });
    }

    if (!toCreate.length) {
      return { week_start: weekStart, created_count: 0, cohorts: [] };
    }

    await sequelize.transaction(async (transaction) => {
      await Promise.all(
        toCreate.map((pair) =>
          ProgramFriendlyWeek.create(
            {
              beneficiaryOneId: pair.beneficiaryOneId,
              beneficiaryTwoId: pair.beneficiaryTwoId,
              weekStart: pair.weekStart,
              status: 'Confirmed',
              notes: pair.notes
            },
            { transaction }
          )
        )
      );
    });

    // Notify paired scholars automatically
    await Notification.bulkCreate(
      toCreate.flatMap((pair) => [
        {
          userId: pair.beneficiaryOneId,
          title: 'Friendly Week Partner Assigned',
          message: `${pair.beneficiaryTwoName} is your Friendly Week partner for the week of ${weekStart}.`,
          type: 'program',
          link: '#/friendly-weeks'
        },
        {
          userId: pair.beneficiaryTwoId,
          title: 'Friendly Week Partner Assigned',
          message: `${pair.beneficiaryOneName} is your Friendly Week partner for the week of ${weekStart}.`,
          type: 'program',
          link: '#/friendly-weeks'
        }
      ])
    ).catch((err) => console.error('Failed creating Friendly Week notifications:', err.message));

    console.log(
      `[Friendly Week Auto-Scheduler] Generated ${toCreate.length} confirmed pairing(s) for week of ${weekStart}.`
    );

    return {
      week_start: weekStart,
      created_count: toCreate.length,
      cohorts: cohortSummaries
    };
  } catch (err) {
    console.error('[Friendly Week Auto-Scheduler] Error:', err.message);
    return { week_start: weekStart, created_count: 0, error: err.message, cohorts: [] };
  } finally {
    isGenerating = false;
  }
}

export function startFriendlyWeekScheduler() {
  if (schedulerInterval) return;

  // Auto-generate current week's pairings shortly after startup if missing
  setTimeout(() => {
    ensureWeeklyFriendlyWeekPairings().catch(() => {});
  }, 6000);

  // Check every hour so every new Monday automatically creates new Confirmed pairings
  schedulerInterval = setInterval(() => {
    ensureWeeklyFriendlyWeekPairings().catch(() => {});
  }, 60 * 60 * 1000);

  console.log('Friendly Week automatic weekly pairing scheduler started (auto-confirms every Monday).');
}
