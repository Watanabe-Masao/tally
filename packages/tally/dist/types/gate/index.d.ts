import type { PromiseList, ProofList, Stages } from "../promise";
export declare function gate(promises: PromiseList, proofs: ProofList, target: Stages, used?: readonly string[]): string[];
