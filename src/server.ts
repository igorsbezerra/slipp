import { loadConfig } from './config.ts';
import { createContainer } from './container.ts';
import { createHttpApp } from './adapters/http/app.ts';

const config = loadConfig();
const { services } = await createContainer(config);
const app = createHttpApp(services);

app.listen(config.port, () => {
  console.log(`Slipp running at http://localhost:${config.port}`);
  // Only the host: the URL may be shared, the token never is.
  console.log(`Database: ${config.database.url.replace(/^(\w+:\/\/[^/?]*).*/, '$1')}`);
});
