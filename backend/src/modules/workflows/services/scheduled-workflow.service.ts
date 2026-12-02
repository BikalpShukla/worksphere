import { prisma } from "../../../config/database";
import {
  executeTaskWorkflows,
} from "./workflow-engine.service";
const POLL_INTERVAL_MS = 60000;
const DAY_MS = 86400000;
const BATCH_SIZE = 100;
export function createScheduledWorkflowService() {
  let running = false;
  let timer:
    | ReturnType<typeof setTimeout>
    | undefined;
  let activeRun: Promise<void> | undefined;
  async function scanTasks(): Promise<void> {
    const now = new Date();
    let cursor: string | undefined;
    while (running) {
      const tasks = await prisma.task.findMany({
        where: {
          status: {
            notIn: ["COMPLETED", "CANCELLED"],
          },
          dueDate: {
            lte: now,
          },
          organization: {
            isActive: true,
          },
          project: {
            status: {
              notIn: ["COMPLETED", "CANCELLED", "ARCHIVED"],
            },
          },
        },
        orderBy: { id: "asc" },
        take: BATCH_SIZE,
        ...(cursor
          ? {
              cursor: { id: cursor },
              skip: 1,
            }
          : {}),
        select: { id: true },
      });
      if (tasks.length === 0) {
        break;
      }
      for (const candidate of tasks) {
        if (!running) {
          break;
        }
        try {
          await prisma.$transaction(async (tx) => {
            const task = await tx.task.findFirst({
              where: {
                id: candidate.id,
                status: {
                  notIn: ["COMPLETED", "CANCELLED"],
                },
                organization: {
                  isActive: true,
                },
                project: {
                  status: {
                    notIn: ["COMPLETED", "CANCELLED", "ARCHIVED"],
                  },
                },
              },
            });
            if (!task?.dueDate) {
              return;
            }
            const remaining =
              task.dueDate.getTime() +
              DAY_MS -
              Date.now();
            if (remaining <= 0) {
              await executeTaskWorkflows(
                tx,
                task,
                undefined,
                ["TASK_OVERDUE"]
              );
            } else if (remaining <= DAY_MS) {
              await executeTaskWorkflows(
                tx,
                task,
                undefined,
                ["TASK_DUE_SOON"]
              );
            }
          }, {
            isolationLevel: "Serializable",
          });
        } catch {
          console.error(
            "Scheduled task workflow execution failed."
          );
        }
      }
      cursor = tasks.at(-1)?.id;
      if (tasks.length < BATCH_SIZE || !cursor) {
        break;
      }
    }
  }
  function schedule(delay = POLL_INTERVAL_MS): void {
    if (!running) {
      return;
    }
    timer = setTimeout(() => {
      activeRun = scanTasks()
        .catch(() => {
          console.error(
            "Scheduled workflow scan failed."
          );
        })
        .finally(() => {
          activeRun = undefined;
          schedule();
        });
    }, delay);
  }
  function start(): void {
    if (running) {
      return;
    }
    running = true;
    schedule(0);
    console.log(
      "Scheduled workflow service started."
    );
  }
  async function stop(): Promise<void> {
    running = false;
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
    await activeRun;
    console.log(
      "Scheduled workflow service stopped."
    );
  }
  return {
    start,
    stop,
  };
}
