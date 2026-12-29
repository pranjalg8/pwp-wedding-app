// Public links shared by the copy buttons and the household message composer.
export function utsavLink(variant: 'tilak' | 'haldi' | 'wedding' | 'reception', first: 'paridhi' | 'pranjal') {
  const order = variant === 'reception' ? 'paridhi' : first;
  return `https://paridhi-weds-pranjal.online/utsav-${variant}-${order}/`;
}
