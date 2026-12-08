// Staged generation protocol: never silently rebase pending writes after erasure.
// A server must atomically validate the generation with each write.
export function validateGeneration(value){
 if(!Number.isSafeInteger(value)||value<1)throw Error('Invalid generation');
 return value;
}
export function bindGeneration({owner,local,server,hasPending,confirmedFresh=false}){
 if(typeof owner!=='string'||!owner||server?.owner!==owner)throw Error('Wrong owner');
 const generation=validateGeneration(server.generation);
 if(local==null){
  if(hasPending&&!confirmedFresh)return {status:'review',generation:null};
  return {status:'ready',generation};
 }
 if(local.owner!==owner)throw Error('Wrong owner');
 const previous=validateGeneration(local.generation);
 if(previous!==generation)return {status:'blocked',generation:previous};
 return {status:'ready',generation};
}
export function fencedWrite({owner,generation,write}){
 validateGeneration(generation);
 if(!owner||write?.row?.user_id!==owner)throw Error('Wrong owner');
 return {...structuredClone(write),expectedGeneration:generation};
}
