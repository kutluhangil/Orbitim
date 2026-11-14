import { registerHooks } from 'node:module';

registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      if (
        (specifier.startsWith('./') || specifier.startsWith('../')) &&
        !specifier.endsWith('.ts') &&
        !specifier.endsWith('.js') &&
        !specifier.endsWith('.mjs')
      ) {
        return nextResolve(`${specifier}.ts`, context);
      }
      throw error;
    }
  }
});
