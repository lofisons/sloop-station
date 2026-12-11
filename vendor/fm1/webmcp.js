// From the FM-1's fork (rmandevs/fm1-vuisdk, ui/fm1/core), by ui/tools/vanilla.mjs: change it there, not here. MIT (LICENSE.txt).
// The FM-1's tools offered to an agent that lives in the browser (WebMCP:
// navigator.modelContext, or document.modelContext where a browser puts it),
// each by its name, what it does and its arguments' schema. A browser without
// WebMCP is offered nothing. What is returned takes them back.
import { FM1_TOOLS, runFm1Tool } from "./tools.js";
/** The FM-1's tools in WebMCP's shape; `took` hears what a take recorded. */
export function webmcpTools(host, { bpm = () => 120, took } = {}) {
    return FM1_TOOLS.map((t) => ({
        name: t.name,
        description: t.about,
        inputSchema: { type: "object", properties: t.params, required: t.required ?? [] },
        annotations: { readOnlyHint: !!t.reads },
        execute: async (input) => {
            const out = await runFm1Tool(host(), t.name, input ?? {}, { bpm: bpm() });
            if (out.recording)
                took?.(out);
            const image = typeof out.data?.image === "string" ? out.data.image : null;
            const content = image
                ? [{ type: "image", data: image.split(",")[1], mimeType: "image/png" }]
                : [{ type: "text", text: JSON.stringify({ ok: out.ok, said: out.said, ...(out.data ? { data: out.data } : {}) }) }];
            return { content, isError: !out.ok };
        },
    }));
}
export function offerFm1Tools(tools) {
    const contexts = [navigator.modelContext, document.modelContext].filter((c, i, all) => typeof c?.registerTool === "function" && all.indexOf(c) === i);
    const stop = new AbortController();
    for (const c of contexts)
        for (const t of tools) {
            try {
                const done = c.registerTool(t, { signal: stop.signal });
                if (done instanceof Promise)
                    done.catch(() => undefined);
            }
            catch {
                // a tool of that name already offered keeps its own
            }
        }
    return () => stop.abort();
}
