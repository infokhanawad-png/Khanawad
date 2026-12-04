// @ts-check
import node from "@prisma/composer/node";
import { compute } from "@prisma/composer-prisma-cloud";
import { postgres, dataContract } from "@prisma/composer-prisma-cloud/orm";
import { rawHttpContract } from "@prisma/composer/http";
import { secretString } from "@prisma/composer/arktype";
import { type } from "arktype";
import contractJson from "./prisma/contract.json" with { type: "json" };

const catalogData = dataContract(contractJson);

export default compute({
  name: "backend",
  deps: { db: postgres(catalogData) },
  input: type({ jwtSecret: secretString() }),
  build: node({ module: import.meta.url, dir: ".", entry: "server.js", dependencies: "external" }),
  expose: { http: rawHttpContract },
});
