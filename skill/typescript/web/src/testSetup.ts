import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// Testing Library does this itself only when Vitest's functions are global.
afterEach(cleanup);
