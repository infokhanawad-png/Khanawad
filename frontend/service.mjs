// @ts-check
import nextjs from "@prisma/composer/nextjs";
import { compute } from "@prisma/composer-prisma-cloud";
import { rawHttp } from "@prisma/composer/http";

export default compute({
  name: "frontend",
  deps: { api: rawHttp() },
  build: nextjs({ module: import.meta.url, appDir: "." }),
});
