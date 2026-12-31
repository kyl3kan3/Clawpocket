import { gateway } from "../../gateway/client";
import { useAgentsStore } from "../agents";
import { useCronStore } from "../cron";

jest.mock("../../gateway/client", () => ({
  gateway: {
    agents: {
      files: { read: jest.fn(), write: jest.fn(), list: jest.fn() },
      update: jest.fn(),
    },
    cron: { update: jest.fn() },
  },
}));

const firstFile = { name: "one", content: "original", updatedAt: 1 };
const agent = { id: "a", name: "previous", createdAt: 1, updatedAt: 1 };
const job = { id: "j", schedule: "daily", message: "original", enabled: true };

beforeEach(() => {
  jest.resetAllMocks();
  useAgentsStore.setState({ agents: [agent], selectedAgentId: "a", files: [firstFile], error: null });
  useCronStore.setState({ jobs: [job], error: null });
});

it("keeps cached content on a rejected write and confirms a later successful write", async () => {
  const write = jest.mocked(gateway.agents.files.write);
  write.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ success: true });
  const { writeFile } = useAgentsStore.getState();
  expect(await writeFile("a", "one", "draft")).toBe(false);
  expect(useAgentsStore.getState().files).toEqual([firstFile]);
  expect(await writeFile("a", "one", "draft")).toBe(true);
  expect(useAgentsStore.getState().files[0].content).toBe("draft");
  expect(useAgentsStore.getState().error).toBeNull();
});

it.each([{ success: false }, {}, undefined])("requires an explicit file acknowledgement (%j)", async result => {
  (gateway.agents.files.write as jest.Mock).mockResolvedValue(result);
  expect(await useAgentsStore.getState().writeFile("a", "one", "draft")).toBe(false);
  expect(useAgentsStore.getState().files).toEqual([firstFile]);
});

it("distinguishes a failed read from a valid empty file", async () => {
  const read = jest.mocked(gateway.agents.files.read);
  read.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ content: "" });
  const { readFile } = useAgentsStore.getState();
  expect(await readFile("a", "one")).toBeNull();
  expect(await readFile("a", "one")).toBe("");
});

it("does not put a late write in another agent's cache", async () => {
  jest.mocked(gateway.agents.files.write).mockResolvedValue({ success: true });
  const pending = useAgentsStore.getState().writeFile("a", "one", "draft");
  useAgentsStore.setState({ selectedAgentId: "b", files: [firstFile] });
  await pending;
  expect(useAgentsStore.getState().files).toEqual([firstFile]);
});

it("only reports agent updates for the correct agent", async () => {
  const next = { ...agent, name: "new" };
  jest.mocked(gateway.agents.update)
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ ...next, id: "wrong" })
    .mockResolvedValueOnce(next);
  const { update } = useAgentsStore.getState();
  expect(await update(next)).toBe(false);
  expect(await update(next)).toBe(false);
  expect(useAgentsStore.getState().agents).toEqual([agent]);
  expect(await update(next)).toBe(true);
  expect(useAgentsStore.getState().agents).toEqual([next]);
});

it("only reports job updates for the correct job", async () => {
  const next = { ...job, message: "new" };
  jest.mocked(gateway.cron.update)
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ ...next, id: "wrong" })
    .mockResolvedValueOnce(next);
  const { update } = useCronStore.getState();
  expect(await update(next)).toBe(false);
  expect(await update(next)).toBe(false);
  expect(useCronStore.getState().jobs).toEqual([job]);
  expect(await update(next)).toBe(true);
  expect(useCronStore.getState().jobs).toEqual([next]);
});
