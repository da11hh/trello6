import { Router, type Express } from "express";
import { db, schema } from "./db.js";
import { eq, desc, sql, and, gte, gt, lt, lte } from "drizzle-orm";
import type { User } from "../shared/types.js";
import multer from "multer";
import path from "node:path";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import { nanoid } from "nanoid";

export function setupRoutes(app: Express) {
  const router = Router();

  // Health check
  router.get("/health", (req, res) => {
    res.json({ status: "ok", timestamp: new Date().toISOString() });
  });

  // User routes
  router.get("/api/user", async (req, res) => {
    try {
      if (process.env.AUTH_DISABLED === "true") {
        // Return a default user for development with UUID
        res.json({
          id: "550e8400-e29b-41d4-a716-446655440000", // Fixed UUID for development
          email: "dev@example.com",
          name: "Development User",
          avatar: null
        });
        return;
      }

      // Check authentication
      if (!req.user) {
        return res.status(401).json({ error: "Not authenticated" });
      }

      res.json(req.user);
    } catch (error) {
      console.error("Error fetching user:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // Workspace routes
  router.get("/api/workspaces", async (req, res) => {
    try {
      const workspaces = await db.select().from(schema.workspaces).orderBy(desc(schema.workspaces.createdAt));
      res.json(workspaces);
    } catch (error) {
      console.error("Error fetching workspaces:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  router.post("/api/workspaces", async (req, res) => {
    try {
      const { name, description } = req.body;
      
      if (!name) {
        return res.status(400).json({ error: "Name is required" });
      }

      const userId = process.env.AUTH_DISABLED === "true" ? "550e8400-e29b-41d4-a716-446655440000" : (req.user as User)?.id;
      if (!userId) {
        return res.status(401).json({ error: "Not authenticated" });
      }

      const workspaces = await db.insert(schema.workspaces).values({
        name,
        description,
        ownerId: userId,
      }).returning();
      const workspace = workspaces[0];

      res.status(201).json(workspace);
    } catch (error) {
      console.error("Error creating workspace:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // Page routes
  router.get("/api/workspaces/:workspaceId/pages", async (req, res) => {
    try {
      const { workspaceId } = req.params;
      const pagesResult = await db.select()
        .from(schema.pages)
        .where(eq(schema.pages.workspaceId, workspaceId))
        .orderBy(desc(schema.pages.createdAt));
      const pages = Array.isArray(pagesResult) ? pagesResult : [];
      
      res.json(pages);
    } catch (error) {
      console.error("Error fetching pages:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  router.post("/api/workspaces/:workspaceId/pages", async (req, res) => {
    try {
      const { workspaceId } = req.params;
      const { title, icon, parentId } = req.body;

      if (!title) {
        return res.status(400).json({ error: "Title is required" });
      }

      const userId = process.env.AUTH_DISABLED === "true" ? "550e8400-e29b-41d4-a716-446655440000" : (req.user as User)?.id;
      if (!userId) {
        return res.status(401).json({ error: "Not authenticated" });
      }

      const result = await db.insert(schema.pages).values({
        title,
        icon,
        workspaceId,
        parentId,
        createdById: userId,
      }).returning();
      const page = Array.isArray(result) ? result[0] : result;

      res.status(201).json(page);
    } catch (error) {
      console.error("Error creating page:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // Board routes  
  router.get("/api/workspaces/:workspaceId/boards", async (req, res) => {
    try {
      const { workspaceId } = req.params;
      const boards = await db.select()
        .from(schema.boards)
        .where(eq(schema.boards.workspaceId, workspaceId))
        .orderBy(desc(schema.boards.createdAt));
      
      res.json(boards);
    } catch (error) {
      console.error("Error fetching boards:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  router.post("/api/workspaces/:workspaceId/boards", async (req, res) => {
    try {
      const { workspaceId } = req.params;
      const { title, description } = req.body;

      if (!title) {
        return res.status(400).json({ error: "Title is required" });
      }

      const userId = process.env.AUTH_DISABLED === "true" ? "550e8400-e29b-41d4-a716-446655440000" : (req.user as User)?.id;
      if (!userId) {
        return res.status(401).json({ error: "Not authenticated" });
      }

      const [board] = await db.insert(schema.boards).values({
        title,
        description,
        workspaceId,
        createdById: userId,
      }).returning();

      res.status(201).json(board);
    } catch (error) {
      console.error("Error creating board:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // Database routes
  router.get("/api/workspaces/:workspaceId/databases", async (req, res) => {
    try {
      const { workspaceId } = req.params;
      const databases = await db.select()
        .from(schema.databases)
        .where(eq(schema.databases.workspaceId, workspaceId))
        .orderBy(desc(schema.databases.createdAt));
      
      res.json(databases);
    } catch (error) {
      console.error("Error fetching databases:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  router.post("/api/workspaces/:workspaceId/databases", async (req, res) => {
    try {
      const { workspaceId } = req.params;
      const { name, description, schema: dbSchema } = req.body;

      if (!name) {
        return res.status(400).json({ error: "Name is required" });
      }

      const userId = process.env.AUTH_DISABLED === "true" ? "550e8400-e29b-41d4-a716-446655440000" : (req.user as User)?.id;
      if (!userId) {
        return res.status(401).json({ error: "Not authenticated" });
      }

      const [database] = await db.insert(schema.databases).values({
        name,
        description,
        schema: dbSchema,
        workspaceId,
        createdById: userId,
      }).returning();

      res.status(201).json(database);
    } catch (error) {
      console.error("Error creating database:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // Individual page routes
  router.get("/api/pages/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const [page] = await db.select()
        .from(schema.pages)
        .where(eq(schema.pages.id, id));
      
      if (!page) {
        return res.status(404).json({ error: "Page not found" });
      }
      
      res.json(page);
    } catch (error) {
      console.error("Error fetching page:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  router.put("/api/pages/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const { title, icon, cover } = req.body;

      const [page] = await db.update(schema.pages)
        .set({ 
          title, 
          icon, 
          updatedAt: new Date()
        })
        .where(eq(schema.pages.id, id))
        .returning();

      if (!page) {
        return res.status(404).json({ error: "Page not found" });
      }

      res.json(page);
    } catch (error) {
      console.error("Error updating page:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // Page blocks routes
  router.get("/api/pages/:id/blocks", async (req, res) => {
    try {
      const { id } = req.params;
      const blocks = await db.select()
        .from(schema.blocks)
        .where(eq(schema.blocks.pageId, id))
        .orderBy(schema.blocks.position);
      
      res.json(blocks);
    } catch (error) {
      console.error("Error fetching blocks:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  router.post("/api/pages/:id/blocks", async (req, res) => {
    try {
      const { id } = req.params;
      const { type, content, position, parentId } = req.body;

      if (!type) {
        return res.status(400).json({ error: "Type is required" });
      }

      const userId = process.env.AUTH_DISABLED === "true" ? "550e8400-e29b-41d4-a716-446655440000" : (req.user as User)?.id;
      if (!userId) {
        return res.status(401).json({ error: "Not authenticated" });
      }

      const block = await db.transaction(async (tx) => {
        // Get the next position if not specified
        let insertPosition = position;
        if (insertPosition === undefined) {
          const lastBlock = await tx.select()
            .from(schema.blocks)
            .where(eq(schema.blocks.pageId, id))
            .orderBy(desc(schema.blocks.position))
            .limit(1);
          insertPosition = lastBlock.length > 0 ? lastBlock[0].position + 1 : 0;
        }

        // Shift existing blocks at the insertion position
        await tx.update(schema.blocks)
          .set({ 
            position: sql`${schema.blocks.position} + 1`,
            updatedAt: new Date()
          })
          .where(
            and(
              eq(schema.blocks.pageId, id),
              gte(schema.blocks.position, insertPosition)
            )
          );

        // Insert the new block
        const [newBlock] = await tx.insert(schema.blocks).values({
          type,
          content,
          pageId: id,
          parentId,
          position: insertPosition,
          createdById: userId,
        }).returning();

        return newBlock;
      });

      res.status(201).json(block);
    } catch (error) {
      console.error("Error creating block:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  router.put("/api/blocks/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const { type, content, position } = req.body;

      const block = await db.transaction(async (tx) => {
        // Get current block info
        const [currentBlock] = await tx.select()
          .from(schema.blocks)
          .where(eq(schema.blocks.id, id));

        if (!currentBlock) {
          throw new Error("Block not found");
        }

        // If position is changing, handle reordering
        if (position !== undefined && position !== currentBlock.position) {
          const oldPosition = currentBlock.position;
          const newPosition = position;

          if (newPosition > oldPosition) {
            // Moving down: shift blocks between old and new position up
            await tx.update(schema.blocks)
              .set({ 
                position: sql`${schema.blocks.position} - 1`,
                updatedAt: new Date()
              })
              .where(
                and(
                  eq(schema.blocks.pageId, currentBlock.pageId),
                  gt(schema.blocks.position, oldPosition),
                  lte(schema.blocks.position, newPosition)
                )
              );
          } else {
            // Moving up: shift blocks between new and old position down
            await tx.update(schema.blocks)
              .set({ 
                position: sql`${schema.blocks.position} + 1`,
                updatedAt: new Date()
              })
              .where(
                and(
                  eq(schema.blocks.pageId, currentBlock.pageId),
                  gte(schema.blocks.position, newPosition),
                  lt(schema.blocks.position, oldPosition)
                )
              );
          }
        }

        // Update the block
        const [updatedBlock] = await tx.update(schema.blocks)
          .set({
            type: type || currentBlock.type,
            content: content || currentBlock.content,
            position: position !== undefined ? position : currentBlock.position,
            updatedAt: new Date(),
          })
          .where(eq(schema.blocks.id, id))
          .returning();

        return updatedBlock;
      });

      if (!block) {
        return res.status(404).json({ error: "Block not found" });
      }

      res.json(block);
    } catch (error) {
      console.error("Error updating block:", error);
      if (error.message === "Block not found") {
        return res.status(404).json({ error: "Block not found" });
      }
      res.status(500).json({ error: "Internal server error" });
    }
  });

  router.delete("/api/blocks/:id", async (req, res) => {
    try {
      const { id } = req.params;

      await db.transaction(async (tx) => {
        // Get block info before deletion
        const [blockToDelete] = await tx.select()
          .from(schema.blocks)
          .where(eq(schema.blocks.id, id));

        if (!blockToDelete) {
          throw new Error("Block not found");
        }

        // Delete the block
        await tx.delete(schema.blocks)
          .where(eq(schema.blocks.id, id));

        // Shift remaining blocks down
        await tx.update(schema.blocks)
          .set({ 
            position: sql`${schema.blocks.position} - 1`,
            updatedAt: new Date()
          })
          .where(
            and(
              eq(schema.blocks.pageId, blockToDelete.pageId),
              gt(schema.blocks.position, blockToDelete.position)
            )
          );
      });

      res.json({ message: "Block deleted successfully" });
    } catch (error) {
      console.error("Error deleting block:", error);
      if (error.message === "Block not found") {
        return res.status(404).json({ error: "Block not found" });
      }
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // Individual board routes
  router.get("/api/boards/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const [board] = await db.select()
        .from(schema.boards)
        .where(eq(schema.boards.id, id));
      
      if (!board) {
        return res.status(404).json({ error: "Board not found" });
      }
      
      res.json(board);
    } catch (error) {
      console.error("Error fetching board:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  router.get("/api/boards/:id/lists", async (req, res) => {
    try {
      const { id } = req.params;
      const lists = await db.select()
        .from(schema.boardLists)
        .where(eq(schema.boardLists.boardId, id))
        .orderBy(schema.boardLists.position);
      
      res.json(lists);
    } catch (error) {
      console.error("Error fetching board lists:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  router.get("/api/boards/:id/cards", async (req, res) => {
    try {
      const { id } = req.params;
      const cards = await db.select()
        .from(schema.cards)
        .innerJoin(schema.boardLists, eq(schema.cards.listId, schema.boardLists.id))
        .where(eq(schema.boardLists.boardId, id))
        .orderBy(schema.cards.position);
      
      res.json(cards.map(row => row.cards));
    } catch (error) {
      console.error("Error fetching board cards:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // Board lists routes
  router.post("/api/board-lists", async (req, res) => {
    try {
      const { title, position, boardId } = req.body;

      if (!title || !boardId) {
        return res.status(400).json({ error: "Title and boardId are required" });
      }

      const [list] = await db.insert(schema.boardLists).values({
        title,
        position: position || 0,
        boardId,
      }).returning();

      res.status(201).json(list);
    } catch (error) {
      console.error("Error creating board list:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // Board cards routes
  router.post("/api/board-cards", async (req, res) => {
    try {
      const { title, description, position, listId, assigneeId, dueDate, labels } = req.body;

      if (!title || !listId) {
        return res.status(400).json({ error: "Title and listId are required" });
      }

      const userId = process.env.AUTH_DISABLED === "true" ? "550e8400-e29b-41d4-a716-446655440000" : (req.user as User)?.id;
      if (!userId) {
        return res.status(401).json({ error: "Not authenticated" });
      }

      const [card] = await db.insert(schema.cards).values({
        title,
        description,
        position: position || 0,
        listId,
        assigneeId,
        dueDate: dueDate ? new Date(dueDate) : null,
        labels,
        createdById: userId,
      }).returning();

      res.status(201).json(card);
    } catch (error) {
      console.error("Error creating board card:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // Board labels routes
  router.get("/api/boards/:boardId/labels", async (req, res) => {
    try {
      const { boardId } = req.params;
      const labels = await db.select()
        .from(schema.labels)
        .where(eq(schema.labels.boardId, boardId))
        .orderBy(schema.labels.position);
      
      res.json(labels);
    } catch (error) {
      console.error("Error fetching board labels:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  router.post("/api/boards/:boardId/labels", async (req, res) => {
    try {
      const { boardId } = req.params;
      const { name, color, position } = req.body;

      if (!name || !color) {
        return res.status(400).json({ error: "Name and color are required" });
      }

      const [label] = await db.insert(schema.labels).values({
        name,
        color,
        position: position || 0,
        boardId,
      }).returning();

      res.status(201).json(label);
    } catch (error) {
      console.error("Error creating label:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  router.patch("/api/labels/:labelId", async (req, res) => {
    try {
      const { labelId } = req.params;
      const { name, color, position } = req.body;

      const updateData: any = { updatedAt: new Date() };
      if (name !== undefined) updateData.name = name;
      if (color !== undefined) updateData.color = color;
      if (position !== undefined) updateData.position = position;

      const [label] = await db.update(schema.labels)
        .set(updateData)
        .where(eq(schema.labels.id, labelId))
        .returning();

      if (!label) {
        return res.status(404).json({ error: "Label not found" });
      }

      res.json(label);
    } catch (error) {
      console.error("Error updating label:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  router.delete("/api/labels/:labelId", async (req, res) => {
    try {
      const { labelId } = req.params;

      // First delete all card-label relationships
      await db.delete(schema.cardLabels)
        .where(eq(schema.cardLabels.labelId, labelId));

      // Then delete the label
      const [deletedLabel] = await db.delete(schema.labels)
        .where(eq(schema.labels.id, labelId))
        .returning();

      if (!deletedLabel) {
        return res.status(404).json({ error: "Label not found" });
      }

      res.json({ message: "Label deleted successfully" });
    } catch (error) {
      console.error("Error deleting label:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // Card labels routes
  router.post("/api/cards/:cardId/labels/:labelId", async (req, res) => {
    try {
      const { cardId, labelId } = req.params;

      // Check if the relationship already exists
      const existing = await db.select()
        .from(schema.cardLabels)
        .where(and(
          eq(schema.cardLabels.cardId, cardId),
          eq(schema.cardLabels.labelId, labelId)
        ));

      if (existing.length > 0) {
        return res.status(409).json({ error: "Label already assigned to card" });
      }

      const [cardLabel] = await db.insert(schema.cardLabels).values({
        cardId,
        labelId,
      }).returning();

      res.status(201).json(cardLabel);
    } catch (error) {
      console.error("Error adding label to card:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  router.delete("/api/cards/:cardId/labels/:labelId", async (req, res) => {
    try {
      const { cardId, labelId } = req.params;

      const [deletedCardLabel] = await db.delete(schema.cardLabels)
        .where(and(
          eq(schema.cardLabels.cardId, cardId),
          eq(schema.cardLabels.labelId, labelId)
        ))
        .returning();

      if (!deletedCardLabel) {
        return res.status(404).json({ error: "Card label relationship not found" });
      }

      res.json({ message: "Label removed from card successfully" });
    } catch (error) {
      console.error("Error removing label from card:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // Board members routes
  router.get("/api/boards/:boardId/members", async (req, res) => {
    try {
      const { boardId } = req.params;
      
      // Get board to find workspace
      const [board] = await db.select()
        .from(schema.boards)
        .where(eq(schema.boards.id, boardId));
      
      if (!board) {
        return res.status(404).json({ error: "Board not found" });
      }

      // Get workspace members
      const members = await db.select({
        id: schema.workspaceMembers.id,
        userId: schema.workspaceMembers.userId,
        role: schema.workspaceMembers.role,
        user: {
          id: schema.users.id,
          email: schema.users.email,
          name: schema.users.name,
          avatar: schema.users.avatar,
        }
      })
      .from(schema.workspaceMembers)
      .innerJoin(schema.users, eq(schema.workspaceMembers.userId, schema.users.id))
      .where(eq(schema.workspaceMembers.workspaceId, board.workspaceId));
      
      res.json(members);
    } catch (error) {
      console.error("Error fetching board members:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // Individual database routes
  router.get("/api/databases/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const [database] = await db.select()
        .from(schema.databases)
        .where(eq(schema.databases.id, id));
      
      if (!database) {
        return res.status(404).json({ error: "Database not found" });
      }
      
      res.json(database);
    } catch (error) {
      console.error("Error fetching database:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  router.get("/api/databases/:id/entries", async (req, res) => {
    try {
      const { id } = req.params;
      const entries = await db.select()
        .from(schema.databaseEntries)
        .where(eq(schema.databaseEntries.databaseId, id))
        .orderBy(desc(schema.databaseEntries.createdAt));
      
      res.json(entries);
    } catch (error) {
      console.error("Error fetching database entries:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  router.post("/api/databases/:id/entries", async (req, res) => {
    try {
      const { id } = req.params;
      const { data } = req.body;

      if (!data) {
        return res.status(400).json({ error: "Data is required" });
      }

      const userId = process.env.AUTH_DISABLED === "true" ? "550e8400-e29b-41d4-a716-446655440000" : (req.user as User)?.id;
      if (!userId) {
        return res.status(401).json({ error: "Not authenticated" });
      }

      const [entry] = await db.insert(schema.databaseEntries).values({
        data,
        databaseId: id,
        createdById: userId,
      }).returning();

      res.status(201).json(entry);
    } catch (error) {
      console.error("Error creating database entry:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // Checklist routes
  // GET /api/cards/:cardId/checklists - listar checklists do cartão
  router.get("/api/cards/:cardId/checklists", async (req, res) => {
    try {
      const { cardId } = req.params;
      
      const checklists = await db.select()
        .from(schema.checklists)
        .where(eq(schema.checklists.cardId, cardId))
        .orderBy(schema.checklists.position);
      
      // Para cada checklist, buscar os items
      const checklistsWithItems = await Promise.all(
        checklists.map(async (checklist) => {
          const items = await db.select()
            .from(schema.checklistItems)
            .where(eq(schema.checklistItems.checklistId, checklist.id))
            .orderBy(schema.checklistItems.position);
          
          const completedCount = items.filter(item => item.completed).length;
          const totalCount = items.length;
          
          return {
            ...checklist,
            items,
            progress: { completed: completedCount, total: totalCount }
          };
        })
      );
      
      res.json(checklistsWithItems);
    } catch (error) {
      console.error("Error fetching card checklists:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // POST /api/cards/:cardId/checklists - criar checklist
  router.post("/api/cards/:cardId/checklists", async (req, res) => {
    try {
      const { cardId } = req.params;
      const { title } = req.body;

      if (!title) {
        return res.status(400).json({ error: "Title is required" });
      }

      // Get next position
      const lastChecklist = await db.select()
        .from(schema.checklists)
        .where(eq(schema.checklists.cardId, cardId))
        .orderBy(desc(schema.checklists.position))
        .limit(1);
      
      const nextPosition = lastChecklist.length > 0 ? lastChecklist[0].position + 1 : 0;

      const [checklist] = await db.insert(schema.checklists).values({
        cardId,
        title,
        position: nextPosition,
      }).returning();

      res.status(201).json({
        ...checklist,
        items: [],
        progress: { completed: 0, total: 0 }
      });
    } catch (error) {
      console.error("Error creating checklist:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // PATCH /api/checklists/:checklistId - editar checklist (título)
  router.patch("/api/checklists/:checklistId", async (req, res) => {
    try {
      const { checklistId } = req.params;
      const { title } = req.body;

      if (!title) {
        return res.status(400).json({ error: "Title is required" });
      }

      const [checklist] = await db.update(schema.checklists)
        .set({ 
          title, 
          updatedAt: new Date() 
        })
        .where(eq(schema.checklists.id, checklistId))
        .returning();

      if (!checklist) {
        return res.status(404).json({ error: "Checklist not found" });
      }

      res.json(checklist);
    } catch (error) {
      console.error("Error updating checklist:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // DELETE /api/checklists/:checklistId - deletar checklist
  router.delete("/api/checklists/:checklistId", async (req, res) => {
    try {
      const { checklistId } = req.params;

      await db.transaction(async (tx) => {
        // First delete all checklist items
        await tx.delete(schema.checklistItems)
          .where(eq(schema.checklistItems.checklistId, checklistId));

        // Then delete the checklist
        const [deletedChecklist] = await tx.delete(schema.checklists)
          .where(eq(schema.checklists.id, checklistId))
          .returning();

        if (!deletedChecklist) {
          throw new Error("Checklist not found");
        }

        // Reorder remaining checklists
        await tx.update(schema.checklists)
          .set({ 
            position: sql`${schema.checklists.position} - 1`,
            updatedAt: new Date()
          })
          .where(
            and(
              eq(schema.checklists.cardId, deletedChecklist.cardId),
              gt(schema.checklists.position, deletedChecklist.position)
            )
          );
      });

      res.json({ message: "Checklist deleted successfully" });
    } catch (error) {
      console.error("Error deleting checklist:", error);
      if (error.message === "Checklist not found") {
        return res.status(404).json({ error: "Checklist not found" });
      }
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // POST /api/checklists/:checklistId/items - adicionar item
  router.post("/api/checklists/:checklistId/items", async (req, res) => {
    try {
      const { checklistId } = req.params;
      const { title } = req.body;

      if (!title) {
        return res.status(400).json({ error: "Title is required" });
      }

      // Get next position
      const lastItem = await db.select()
        .from(schema.checklistItems)
        .where(eq(schema.checklistItems.checklistId, checklistId))
        .orderBy(desc(schema.checklistItems.position))
        .limit(1);
      
      const nextPosition = lastItem.length > 0 ? lastItem[0].position + 1 : 0;

      const [item] = await db.insert(schema.checklistItems).values({
        checklistId,
        title,
        completed: false,
        position: nextPosition,
      }).returning();

      res.status(201).json(item);
    } catch (error) {
      console.error("Error creating checklist item:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // PATCH /api/checklist-items/:itemId - editar item (título, completed)
  router.patch("/api/checklist-items/:itemId", async (req, res) => {
    try {
      const { itemId } = req.params;
      const { title, completed } = req.body;

      const updateData: any = { updatedAt: new Date() };
      if (title !== undefined) updateData.title = title;
      if (completed !== undefined) updateData.completed = completed;

      const [item] = await db.update(schema.checklistItems)
        .set(updateData)
        .where(eq(schema.checklistItems.id, itemId))
        .returning();

      if (!item) {
        return res.status(404).json({ error: "Checklist item not found" });
      }

      res.json(item);
    } catch (error) {
      console.error("Error updating checklist item:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // DELETE /api/checklist-items/:itemId - deletar item
  router.delete("/api/checklist-items/:itemId", async (req, res) => {
    try {
      const { itemId } = req.params;

      await db.transaction(async (tx) => {
        // Get item info before deletion
        const [itemToDelete] = await tx.select()
          .from(schema.checklistItems)
          .where(eq(schema.checklistItems.id, itemId));

        if (!itemToDelete) {
          throw new Error("Checklist item not found");
        }

        // Delete the item
        await tx.delete(schema.checklistItems)
          .where(eq(schema.checklistItems.id, itemId));

        // Reorder remaining items
        await tx.update(schema.checklistItems)
          .set({ 
            position: sql`${schema.checklistItems.position} - 1`,
            updatedAt: new Date()
          })
          .where(
            and(
              eq(schema.checklistItems.checklistId, itemToDelete.checklistId),
              gt(schema.checklistItems.position, itemToDelete.position)
            )
          );
      });

      res.json({ message: "Checklist item deleted successfully" });
    } catch (error) {
      console.error("Error deleting checklist item:", error);
      if (error.message === "Checklist item not found") {
        return res.status(404).json({ error: "Checklist item not found" });
      }
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // PUT /api/checklists/:checklistId/items/reorder - reordenar itens
  router.put("/api/checklists/:checklistId/items/reorder", async (req, res) => {
    try {
      const { checklistId } = req.params;
      const { itemIds } = req.body; // Array of item IDs in new order

      if (!Array.isArray(itemIds)) {
        return res.status(400).json({ error: "itemIds must be an array" });
      }

      await db.transaction(async (tx) => {
        // Update positions for all items
        for (let i = 0; i < itemIds.length; i++) {
          await tx.update(schema.checklistItems)
            .set({ 
              position: i,
              updatedAt: new Date()
            })
            .where(
              and(
                eq(schema.checklistItems.id, itemIds[i]),
                eq(schema.checklistItems.checklistId, checklistId)
              )
            );
        }
      });

      // Return updated items
      const items = await db.select()
        .from(schema.checklistItems)
        .where(eq(schema.checklistItems.checklistId, checklistId))
        .orderBy(schema.checklistItems.position);

      res.json(items);
    } catch (error) {
      console.error("Error reordering checklist items:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // Multer configuration for file uploads
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const uploadsPath = path.join(__dirname, '../uploads');

  // Ensure uploads directory exists
  if (!fs.existsSync(uploadsPath)) {
    fs.mkdirSync(uploadsPath, { recursive: true });
  }

  const storage = multer.diskStorage({
    destination: function (req, file, cb) {
      cb(null, uploadsPath);
    },
    filename: function (req, file, cb) {
      // Generate unique filename with original extension
      const uniqueName = nanoid(16);
      const ext = path.extname(file.originalname);
      cb(null, uniqueName + ext);
    }
  });

  const fileFilter = (req: any, file: any, cb: any) => {
    // Allowed file types (Trello-like)
    const allowedTypes = [
      // Images
      'image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp', 'image/bmp',
      // Documents
      'application/pdf',
      'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      // Text files
      'text/plain', 'text/csv',
      // Archives
      'application/zip', 'application/x-zip-compressed',
      // Others
      'application/json'
    ];

    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Tipo de arquivo não permitido'), false);
    }
  };

  const upload = multer({
    storage: storage,
    fileFilter: fileFilter,
    limits: {
      fileSize: 10 * 1024 * 1024 // 10MB limit
    }
  });

  // GET /api/cards/:cardId/attachments - List card attachments
  router.get("/api/cards/:cardId/attachments", async (req, res) => {
    try {
      const { cardId } = req.params;
      
      const attachments = await db.select()
        .from(schema.attachments)
        .where(and(
          eq(schema.attachments.entityType, 'card'),
          eq(schema.attachments.entityId, cardId)
        ))
        .orderBy(desc(schema.attachments.createdAt));
      
      res.json(attachments);
    } catch (error) {
      console.error("Error fetching attachments:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // POST /api/cards/:cardId/attachments - Upload file attachment
  router.post("/api/cards/:cardId/attachments", upload.single('file'), async (req, res) => {
    try {
      const { cardId } = req.params;
      
      if (!req.file) {
        return res.status(400).json({ error: "Nenhum arquivo enviado" });
      }

      const userId = process.env.AUTH_DISABLED === "true" ? "550e8400-e29b-41d4-a716-446655440000" : (req.user as User)?.id;
      if (!userId) {
        return res.status(401).json({ error: "Not authenticated" });
      }

      // Verify card exists
      const [card] = await db.select()
        .from(schema.cards)
        .where(eq(schema.cards.id, cardId))
        .limit(1);

      if (!card) {
        // Clean up uploaded file if card doesn't exist
        fs.unlinkSync(req.file.path);
        return res.status(404).json({ error: "Card not found" });
      }

      const fileUrl = `/uploads/${req.file.filename}`;
      
      const [attachment] = await db.insert(schema.attachments).values({
        filename: req.file.originalname,
        url: fileUrl,
        size: req.file.size,
        mimeType: req.file.mimetype,
        entityType: 'card',
        entityId: cardId,
        uploadedById: userId,
      }).returning();

      res.status(201).json(attachment);
    } catch (error) {
      console.error("Error uploading attachment:", error);
      
      // Clean up file if database operation failed
      if (req.file && fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }
      
      if (error.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ error: "Arquivo muito grande. Limite máximo: 10MB" });
      }
      
      if (error.message === 'Tipo de arquivo não permitido') {
        return res.status(400).json({ error: error.message });
      }
      
      res.status(500).json({ error: "Erro interno do servidor" });
    }
  });

  // DELETE /api/attachments/:attachmentId - Delete attachment
  router.delete("/api/attachments/:attachmentId", async (req, res) => {
    try {
      const { attachmentId } = req.params;
      
      const userId = process.env.AUTH_DISABLED === "true" ? "550e8400-e29b-41d4-a716-446655440000" : (req.user as User)?.id;
      if (!userId) {
        return res.status(401).json({ error: "Not authenticated" });
      }

      // Get attachment info before deletion
      const [attachment] = await db.select()
        .from(schema.attachments)
        .where(eq(schema.attachments.id, attachmentId))
        .limit(1);

      if (!attachment) {
        return res.status(404).json({ error: "Attachment not found" });
      }

      // Delete from database
      await db.delete(schema.attachments)
        .where(eq(schema.attachments.id, attachmentId));

      // Delete physical file
      const filename = attachment.url.split('/').pop();
      if (filename) {
        const filePath = path.join(uploadsPath, filename);
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
      }

      res.json({ message: "Attachment deleted successfully" });
    } catch (error) {
      console.error("Error deleting attachment:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // Mount the router
  app.use(router);
}