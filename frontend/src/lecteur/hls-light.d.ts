/** La version légère n'a pas ses propres types ; ce sont ceux de la version complète. */
declare module "hls.js/light" {
  export * from "hls.js";
  export { default } from "hls.js";
}
