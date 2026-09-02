import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  createTicketViewMock,
  deleteTicketViewMock,
  getPrismaClientMock,
  reorderTicketViewsMock,
  requireRoleMock,
  revalidatePathMock,
  updateTicketViewMock,
} = vi.hoisted(() => ({
  createTicketViewMock: vi.fn(),
  updateTicketViewMock: vi.fn(),
  deleteTicketViewMock: vi.fn(),
  reorderTicketViewsMock: vi.fn(),
  requireRoleMock: vi.fn(),
  getPrismaClientMock: vi.fn(() => ({ mocked: true })),
  revalidatePathMock: vi.fn(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: revalidatePathMock,
}));

vi.mock("../../lib/auth/guards", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/auth/guards")>();
  return {
    ...actual,
    requireRole: requireRoleMock,
  };
});

vi.mock("../../lib/prisma", () => ({
  getPrismaClient: getPrismaClientMock,
}));

vi.mock("../../lib/tickets/server/view-service", () => ({
  createTicketView: createTicketViewMock,
  updateTicketView: updateTicketViewMock,
  deleteTicketView: deleteTicketViewMock,
  reorderTicketViews: reorderTicketViewsMock,
}));

describe("ticket view actions", () => {
  beforeEach(() => {
    createTicketViewMock.mockReset();
    updateTicketViewMock.mockReset();
    deleteTicketViewMock.mockReset();
    reorderTicketViewsMock.mockReset();
    requireRoleMock.mockReset();
    getPrismaClientMock.mockClear();
    revalidatePathMock.mockReset();
    requireRoleMock.mockResolvedValue({
      id: "admin-1",
      role: "ADMIN",
    });
  });

  it("rejects update for a system view id", async () => {
    const { updateTicketViewAction } = await import(
      "../../app/(protected)/tickets/view-actions"
    );
    const formData = new FormData();
    formData.set("id", "system:all-open");
    formData.set("name", "All Open");
    formData.set("description", "desc");
    formData.set("adminOnly", "true");
    formData.set("sort", "NEWEST");
    formData.set("conditions", JSON.stringify({ assignmentScope: "ALL", work: "WORK_ONLY" }));

    const state = await updateTicketViewAction({}, formData);

    expect(state.error).toBe("System ticket views cannot be changed.");
    expect(updateTicketViewMock).not.toHaveBeenCalled();
    expect(revalidatePathMock).not.toHaveBeenCalled();
    expect(requireRoleMock).toHaveBeenCalledWith(["ADMIN"]);
  });

  it("rejects delete for a system view id", async () => {
    const { deleteTicketViewAction } = await import(
      "../../app/(protected)/tickets/view-actions"
    );
    const formData = new FormData();
    formData.set("id", "system:my-open");

    const state = await deleteTicketViewAction({}, formData);

    expect(state.error).toBe("System ticket views cannot be changed.");
    expect(deleteTicketViewMock).not.toHaveBeenCalled();
    expect(revalidatePathMock).not.toHaveBeenCalled();
    expect(requireRoleMock).toHaveBeenCalledWith(["ADMIN"]);
  });

  it("rejects reorder payloads that contain a system view id", async () => {
    const { reorderTicketViewsAction } = await import(
      "../../app/(protected)/tickets/view-actions"
    );
    const formData = new FormData();
    formData.set("idsInOrder", JSON.stringify(["custom-1", "system:unassigned"]));

    const state = await reorderTicketViewsAction({}, formData);

    expect(state.error).toBe("System ticket views cannot be changed.");
    expect(reorderTicketViewsMock).not.toHaveBeenCalled();
    expect(revalidatePathMock).not.toHaveBeenCalled();
    expect(requireRoleMock).toHaveBeenCalledWith(["ADMIN"]);
  });

  it("creates a ticket view from the name slug and revalidates workspace tickets", async () => {
    const { createTicketViewAction } = await import(
      "../../app/(protected)/tickets/view-actions"
    );
    const formData = new FormData();
    formData.set("slug", "ignored-client-slug");
    formData.set("name", "VIP Followups");
    formData.set("description", "Important tickets");
    formData.set("adminOnly", "true");
    formData.set("sort", "NEWEST");
    formData.set(
      "conditions",
      JSON.stringify({ assignmentScope: "ALL", work: "WORK_ONLY", tagsAny: ["vip"] }),
    );

    const state = await createTicketViewAction({}, formData);

    expect(state).toEqual({ success: "Ticket view created." });
    expect(createTicketViewMock).toHaveBeenCalledOnce();
    expect(createTicketViewMock.mock.calls[0]?.[1]).toMatchObject({
      slug: "vip-followups",
      name: "VIP Followups",
    });
    expect(revalidatePathMock).toHaveBeenCalledWith("/workspace/tickets");
    expect(requireRoleMock).toHaveBeenCalledWith(["ADMIN"]);
  });

  it("rejects a create name that cannot form a URL", async () => {
    const { createTicketViewAction } = await import(
      "../../app/(protected)/tickets/view-actions"
    );
    const formData = new FormData();
    formData.set("name", "!!!");
    formData.set("sort", "NEWEST");
    formData.set(
      "conditions",
      JSON.stringify({ assignmentScope: "ALL", work: "WORK_ONLY" }),
    );

    const state = await createTicketViewAction({}, formData);

    expect(state).toEqual({ error: "Use letters or numbers in the view name." });
    expect(createTicketViewMock).not.toHaveBeenCalled();
    expect(revalidatePathMock).not.toHaveBeenCalled();
  });

  it("passes duplicate-name errors through to the manager", async () => {
    createTicketViewMock.mockRejectedValueOnce(
      new Error("A view with this name already exists. Try a different one."),
    );
    const { createTicketViewAction } = await import(
      "../../app/(protected)/tickets/view-actions"
    );
    const formData = new FormData();
    formData.set("name", "VIP Followups");
    formData.set("sort", "NEWEST");
    formData.set(
      "conditions",
      JSON.stringify({ assignmentScope: "ALL", work: "WORK_ONLY" }),
    );

    const state = await createTicketViewAction({}, formData);

    expect(state).toEqual({
      error: "A view with this name already exists. Try a different one.",
    });
  });

  it("updates a ticket view and revalidates workspace tickets", async () => {
    const { updateTicketViewAction } = await import(
      "../../app/(protected)/tickets/view-actions"
    );
    const formData = new FormData();
    formData.set("id", "custom-view-1");
    formData.set("name", "VIP updated");
    formData.set("description", "Updated desc");
    formData.set("adminOnly", "false");
    formData.set("sort", "PRIORITY_HIGH");
    formData.set(
      "conditions",
      JSON.stringify({ assignmentScope: "ALL", work: "WORK_ONLY", tagsAll: ["vip"] }),
    );

    const state = await updateTicketViewAction({}, formData);

    expect(state).toEqual({ success: "Ticket view updated." });
    expect(updateTicketViewMock).toHaveBeenCalledOnce();
    expect(revalidatePathMock).toHaveBeenCalledWith("/workspace/tickets");
    expect(requireRoleMock).toHaveBeenCalledWith(["ADMIN"]);
  });

  it("deletes a ticket view and revalidates workspace tickets", async () => {
    const { deleteTicketViewAction } = await import(
      "../../app/(protected)/tickets/view-actions"
    );
    const formData = new FormData();
    formData.set("id", "custom-view-2");

    const state = await deleteTicketViewAction({}, formData);

    expect(state).toEqual({ success: "Ticket view deleted." });
    expect(deleteTicketViewMock).toHaveBeenCalledOnce();
    expect(revalidatePathMock).toHaveBeenCalledWith("/workspace/tickets");
    expect(requireRoleMock).toHaveBeenCalledWith(["ADMIN"]);
  });

  it("reorders ticket views and revalidates workspace tickets", async () => {
    const { reorderTicketViewsAction } = await import(
      "../../app/(protected)/tickets/view-actions"
    );
    const formData = new FormData();
    formData.set("idsInOrder", JSON.stringify(["custom-1", "custom-2"]));

    const state = await reorderTicketViewsAction({}, formData);

    expect(state).toEqual({ success: "Ticket views reordered." });
    expect(reorderTicketViewsMock).toHaveBeenCalledOnce();
    expect(revalidatePathMock).toHaveBeenCalledWith("/workspace/tickets");
    expect(requireRoleMock).toHaveBeenCalledWith(["ADMIN"]);
  });
});
