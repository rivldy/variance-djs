import { Event } from "../core/Event";
import { EventInfo } from "../core/decorators";
import { logger } from "../utils/logger";

@EventInfo("clientReady", true)
export default class ReadyEvent extends Event<"clientReady"> {
  execute() {
    logger.ready(`Logged in as ${this.client.user?.tag}`);
  }
}
