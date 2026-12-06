export async function createAgentPlan(task) {
  if (typeof task !== "string" || !task.trim()) {
    throw new Error("Please provide a valid task.");
  }

  if (!process.env.GROQ_API_KEY) {
    throw new Error("GROQ_API_KEY missing.");
  }

  const response = await fetch(
    "https://api.groq.com/openai/v1/chat/completions",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.GROQ_API_KEY}`
      },
      body: JSON.stringify({
        model: "openai/gpt-oss-20b",
        temperature: 0.2,
        messages: [
          {
            role: "system",
            content: `You are NH ASTRA Agent Planner.
Create a practical plan for the user's task.
Return ONLY valid JSON in this format:
{
  "goal": "task goal",
  "steps": [
    {"step": 1, "action": "action description"}
  ],
  "requires_permission": false
}
Do not claim that any action has been executed.
Keep steps clear and realistic.`
          },
          {
            role: "user",
            content: task.trim().slice(0, 3000)
          }
        ]
      })
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error?.message || "Agent planning failed.");
  }

  const result = data.choices?.[0]?.message?.content;

  if (!result) {
    throw new Error("Empty agent response.");
  }

  const clean = result.replace(/```json|```/g, "").trim();
  const start = clean.indexOf("{");
  const end = clean.lastIndexOf("}");

  if (start === -1 || end === -1) {
    throw new Error("Invalid agent plan.");
  }

  return JSON.parse(clean.slice(start, end + 1));
}
