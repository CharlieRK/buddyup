// swagger-ui-react ships no type declarations. Only the props this app passes are typed, so a
// wrong prop name is still a compile error.
declare module "swagger-ui-react" {
  import type { ComponentType } from "react";

  type SwaggerUIPlugin = { wrapComponents?: Record<string, () => () => null> };

  type SwaggerUIProps = {
    url?: string;
    docExpansion?: "list" | "full" | "none";
    defaultModelsExpandDepth?: number;
    tryItOutEnabled?: boolean;
    plugins?: SwaggerUIPlugin[];
  };

  const SwaggerUI: ComponentType<SwaggerUIProps>;
  export default SwaggerUI;
}
