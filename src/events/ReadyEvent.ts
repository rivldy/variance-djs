import { Event } from "../core/Event";
import { EventInfo } from "../core/decorators";

@EventInfo("clientReady", true)
export default class ReadyEvent extends Event<"clientReady"> {
  execute() {
    console.log(`Logged in as ${this.client.user?.tag}`);
  }
}
