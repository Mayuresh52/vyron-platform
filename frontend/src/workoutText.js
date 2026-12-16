// Plain text of a routine, formatted for WhatsApp (*bold* works there).
export function planText(plan, gymName) {
  const lines = [`*${gymName}*`, `*${plan.name}*`];
  const meta = [plan.goal, plan.difficulty].filter(Boolean).join(" \u00b7 ");
  if (meta) lines.push(meta);
  const days = {};
  (plan.items || []).forEach((it) => {
    (days[it.day] = days[it.day] || []).push(it);
  });
  Object.keys(days)
    .sort((a, b) => a - b)
    .forEach((day) => {
      const list = days[day];
      const title = list[0].day_title;
      lines.push("", `*Day ${day}${title ? ` \u2013 ${title}` : ""}*`);
      list.forEach((it, i) => {
        const linked = i > 0 && it.superset != null && it.superset === list[i - 1].superset;
        const rest = it.rest_seconds ? ` \u00b7 rest ${it.rest_seconds}s` : "";
        lines.push(`${linked ? "[Superset] " : `${i + 1}. `}${it.exercise} \u2013 ${it.sets} \u00d7 ${it.reps}${rest}`);
      });
    });
  if (plan.notes) lines.push("", plan.notes);
  lines.push("", "Stay consistent!");
  return lines.join("\n");
}