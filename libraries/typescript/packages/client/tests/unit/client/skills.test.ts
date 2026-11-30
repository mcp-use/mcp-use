import { describe, expect, it, vi } from "vitest";
import { MCPConnection } from "../../../src/core/session.js";

describe("Skills over MCP client operations", () => {
  it("paginates the complete catalog through the raw extension method", async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce({
        skills: [
          { uri: "skill://one/SKILL.md", frontmatter: {}, resources: [] },
        ],
        nextCursor: "page-2",
      })
      .mockResolvedValueOnce({
        skills: [
          { uri: "skill://two/SKILL.md", frontmatter: {}, resources: [] },
        ],
      });
    const connection = new MCPConnection({ request } as never);

    await expect(connection.listAllSkills()).resolves.toMatchObject({
      skills: [
        { uri: "skill://one/SKILL.md" },
        { uri: "skill://two/SKILL.md" },
      ],
    });
    expect(request).toHaveBeenNthCalledWith(1, "skills/list", {}, undefined);
    expect(request).toHaveBeenNthCalledWith(
      2,
      "skills/list",
      { cursor: "page-2" },
      undefined
    );
  });

  it("fails closed on repeated pagination cursors", async () => {
    const request = vi.fn().mockResolvedValue({
      skills: [],
      nextCursor: "same",
    });
    const connection = new MCPConnection({ request } as never);
    await expect(connection.listAllSkills()).rejects.toThrow(
      "repeated pagination cursor"
    );
  });

  it("addresses skills and directories by URI", async () => {
    const request = vi.fn().mockResolvedValue({});
    const connection = new MCPConnection({ request } as never);
    await connection.getSkill("skill://one/SKILL.md");
    await connection.readResourceDirectory("skill://one/references", "next");
    expect(request).toHaveBeenNthCalledWith(
      1,
      "skills/get",
      { uri: "skill://one/SKILL.md" },
      undefined
    );
    expect(request).toHaveBeenNthCalledWith(
      2,
      "resources/directory/read",
      { uri: "skill://one/references", cursor: "next" },
      undefined
    );
  });

  it("preserves SEP-2640 cache hints on list, get, and directory read results", async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce({
        skills: [
          { uri: "skill://one/SKILL.md", frontmatter: {}, resources: [] },
        ],
        ttlMs: 0,
        cacheScope: "private",
      })
      .mockResolvedValueOnce({
        skill: { uri: "skill://one/SKILL.md", frontmatter: {}, resources: [] },
        ttlMs: 30000,
        cacheScope: "private",
      })
      .mockResolvedValueOnce({
        resources: [{ uri: "skill://one/references/guide.md" }],
        ttlMs: 0,
        cacheScope: "public",
      });
    const connection = new MCPConnection({ request } as never);

    await expect(connection.listSkills()).resolves.toMatchObject({
      ttlMs: 0,
      cacheScope: "private",
    });
    await expect(
      connection.getSkill("skill://one/SKILL.md")
    ).resolves.toMatchObject({
      ttlMs: 30000,
      cacheScope: "private",
    });
    await expect(
      connection.readResourceDirectory("skill://one/references")
    ).resolves.toMatchObject({
      ttlMs: 0,
      cacheScope: "public",
    });
  });

  it("aggregates SEP-2640 cache hints conservatively across listAllSkills pages", async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce({
        skills: [
          { uri: "skill://one/SKILL.md", frontmatter: {}, resources: [] },
        ],
        nextCursor: "page-2",
        ttlMs: 30000,
        cacheScope: "public",
      })
      .mockResolvedValueOnce({
        skills: [
          { uri: "skill://two/SKILL.md", frontmatter: {}, resources: [] },
        ],
        ttlMs: 5000,
        cacheScope: "private",
      });
    const connection = new MCPConnection({ request } as never);

    await expect(connection.listAllSkills()).resolves.toEqual({
      skills: [
        { uri: "skill://one/SKILL.md", frontmatter: {}, resources: [] },
        { uri: "skill://two/SKILL.md", frontmatter: {}, resources: [] },
      ],
      ttlMs: 5000,
      cacheScope: "private",
    });
  });

  it.each([
    {
      name: "a page without hints",
      second: {},
      expected: {},
    },
    {
      name: "a page with invalid hints",
      second: { ttlMs: -5, cacheScope: "shared" },
      expected: {},
    },
    {
      name: "a private page without a ttl",
      second: { cacheScope: "private" },
      expected: { cacheScope: "private" },
    },
  ])(
    "drops listAllSkills hints that $name leaves unknown",
    async ({ second, expected }) => {
      const request = vi
        .fn()
        .mockResolvedValueOnce({
          skills: [],
          nextCursor: "page-2",
          ttlMs: 30000,
          cacheScope: "public",
        })
        .mockResolvedValueOnce({ skills: [], ...second });
      const connection = new MCPConnection({ request } as never);

      await expect(connection.listAllSkills()).resolves.toEqual({
        skills: [],
        ...expected,
      });
    }
  );
});
