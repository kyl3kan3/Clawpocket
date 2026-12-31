import { create } from "zustand";
import { gateway } from "../gateway/client";
import type { Agent, AgentFile } from "../gateway/types";

interface AgentsState {
  agents: Agent[];
  selectedAgentId: string | null;
  files: AgentFile[];
  loading: boolean;
  error: string | null;

  fetch: () => Promise<void>;
  create: (params: Partial<Agent>) => Promise<Agent | null>;
  update: (params: { id: string } & Partial<Agent>) => Promise<boolean>;
  remove: (id: string) => Promise<void>;
  select: (id: string | null) => void;

  // Files
  fetchFiles: (agentId: string) => Promise<void>;
  readFile: (agentId: string, name: string) => Promise<string | null>;
  writeFile: (agentId: string, name: string, content: string) => Promise<boolean>;

  clearError: () => void;
}

export const useAgentsStore = create<AgentsState>((set, get) => ({
  agents: [],
  selectedAgentId: null,
  files: [],
  loading: false,
  error: null,

  fetch: async () => {
    set({ loading: true, error: null });
    try {
      const result = await gateway.agents.list();
      set({ agents: result.agents, loading: false });
    } catch (err) {
      set({
        loading: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  },

  create: async (params) => {
    try {
      const agent = await gateway.agents.create(params);
      set((s) => ({ agents: [...s.agents, agent] }));
      return agent;
    } catch (err) {
      set({ error: err instanceof Error ? err.message : String(err) });
      return null;
    }
  },

  update: async (params) => {
    try {
      const agent = await gateway.agents.update(params);
      if (agent?.id !== params.id || typeof agent.name !== "string") {
        throw new Error("Update was not confirmed");
      }
      set((s) => ({
        error: null,
        agents: s.agents.map((a) => (a.id === params.id ? agent : a)),
      }));
      return true;
    } catch (err) {
      set({ error: err instanceof Error ? err.message : String(err) });
      return false;
    }
  },

  remove: async (id) => {
    try {
      await gateway.agents.delete({ id });
      set((s) => ({
        agents: s.agents.filter((a) => a.id !== id),
        selectedAgentId:
          s.selectedAgentId === id ? null : s.selectedAgentId,
      }));
    } catch (err) {
      set({ error: err instanceof Error ? err.message : String(err) });
    }
  },

  select: (id) => set({ selectedAgentId: id, files: [] }),

  fetchFiles: async (agentId) => {
    set({ selectedAgentId: agentId, files: [], error: null });
    try {
      const result = await gateway.agents.files.list({ agentId });
      if (get().selectedAgentId === agentId) set({ files: result.files });
    } catch (err) {
      set({ error: err instanceof Error ? err.message : String(err) });
    }
  },

  readFile: async (agentId, name) => {
    try {
      const result = await gateway.agents.files.read({ agentId, name });
      if (typeof result?.content !== "string") throw new Error("File contents unavailable");
      return result.content;
    } catch (err) {
      set({ error: err instanceof Error ? err.message : String(err) });
      return null;
    }
  },

  writeFile: async (agentId, name, content) => {
    try {
      const result = await gateway.agents.files.write({ agentId, name, content });
      if (result?.success !== true) throw new Error("File update was not confirmed");
      set((s) => s.selectedAgentId !== agentId ? s : ({
        error: null,
        files: s.files.map((f) =>
          f.name === name ? { ...f, content, updatedAt: Date.now() } : f
        ),
      }));
      return true;
    } catch (err) {
      set({ error: err instanceof Error ? err.message : String(err) });
      return false;
    }
  },

  clearError: () => set({ error: null }),
}));
