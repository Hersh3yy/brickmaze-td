// Everyone picks a name on the home screen first; the games use it (and later the scores server).
export default defineNuxtRouteMiddleware((to) => {
  if (to.path === '/') return;
  const { name } = usePlayerName();
  if (!name.value) return navigateTo('/');
});
