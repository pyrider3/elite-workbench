export type Item=Record<string,any>;
export async function api(path:string,body?:Item){
 const r=await fetch('/api'+path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});
 const data=await r.json();if(!r.ok)throw Error(data.error||'请求失败');return data;
}
export const entrancePath=(slug:string)=>'/baoming/'+encodeURIComponent(slug);
export const randomSlug=()=>crypto.randomUUID().replaceAll('-','').slice(0,16);
