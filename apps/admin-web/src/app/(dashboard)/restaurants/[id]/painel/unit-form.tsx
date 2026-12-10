'use client'
import {useState, type FormEvent} from 'react'
import {useRouter} from 'next/navigation'
import {createClient} from '@/lib/supabase/client'

type Dish={id:string,name:string,description:string|null,original_price:number|null,photo_url:string|null}
type Rule={id:string,available_days:number[]|null,available_hours_start:string|null,available_hours_end:string|null}
type Report={coupon_id:string,item:string|null,reason:string,status:string,resolution:string|null,created_at:string,used_at:string|null}
const days=['Dom','Seg','Ter','Qua','Qui','Sex','Sáb']
const date=(s:string)=>new Date(s).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})
export function UnitForm({unit,dish,rule,report,label,newRule}:{unit:string,dish?:Dish,rule?:Rule,report?:Report,label?:string,newRule?:boolean}) {
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('')
 const router=useRouter()
 async function submit(e:FormEvent<HTMLFormElement>) {
  e.preventDefault()
  if(busy)return
  const form=e.currentTarget, f=new FormData(form), val=(k:string)=>String(f.get(k)??'').trim()
  const db=createClient()
  setBusy(true);setMessage('')
  try {
   if(dish){
    let photo=dish.photo_url
    const file=f.get('photo')
    if(file instanceof File && file.size){
     const ext=({'image/jpeg':'jpg','image/png':'png','image/webp':'webp'} as Record<string,string>)[file.type]
     if(!ext || file.size>5242880)throw Error('Use JPG, PNG ou WebP de até 5 MB.')
     const bucket=db.storage.from('admin-dish-photos'), path=unit+'/'+dish.id+'/'+crypto.randomUUID()+'.'+ext
     const upload=await bucket.upload(path,file)
     if(upload.error)throw upload.error
     photo=bucket.getPublicUrl(path).data.publicUrl
    }
    const {error}=await db.from('benefits').update({name:val('name'),description:val('description')||null,original_price:val('price')?Math.round(Number(val('price'))*100):null,photo_url:photo}).eq('id',dish.id).eq('restaurant_id',unit).select('id').single()
    if(error)throw error
   }else if(report){
    const {error}=await db.rpc('resolve_experience_refusal',{unit,receipt:report.coupon_id,decision:val('decision'),message:val('resolution')})
    if(error)throw error
   }else{
    const selected=f.getAll('day').map(Number)
    if(!selected.length)throw Error('Selecione os dias.')
    const fields={available_days:selected,available_hours_start:val('start'),available_hours_end:val('end')}
    const query=rule?db.from('benefit_rules').update(fields).eq('restaurant_id',unit).eq('id',rule.id):db.from('benefit_rules').insert({...fields,restaurant_id:unit,is_active:true})
    const {error}=await query.select('id').single()
    if(error)throw error
    if(newRule)form.reset()
   }
   setMessage('Salvo.');router.refresh()
  }catch(err){setMessage((err as Error).message||'Falha ao salvar.')}finally{setBusy(false)}
 }
 const open=!report||report.status==='aberta'
 return <form onSubmit={submit} className="grid gap-3 rounded-xl border bg-white p-4 [&_input]:border [&_input]:p-1 [&_textarea]:border [&_label]:grid">
 {dish && <><label>Prato<input required name="name" defaultValue={dish.name}/></label><label>Descrição<textarea name="description" defaultValue={dish.description||''}/></label><label>Preço (R$)<input name="price" type="number" step=".01" min="0" defaultValue={dish.original_price==null?'':dish.original_price/100}/></label>{dish.photo_url&&<img className="h-24 rounded object-cover" src={dish.photo_url} alt={dish.name}/>}<label>Trocar foto<input name="photo" type="file" accept="image/jpeg,image/png,image/webp"/></label></>}
 {(rule||newRule)&&<><strong>{label||'Adicionar horário da unidade'}</strong><div className="flex flex-wrap gap-3">{days.map((day,i)=><label key={day}><input type="checkbox" name="day" value={i} defaultChecked={rule?rule.available_days?.includes(i)??true:false}/>{day}</label>)}</div><label>Início<input required type="time" name="start" defaultValue={rule?.available_hours_start?.slice(0,5)}/></label><label>Fim<input required type="time" name="end" defaultValue={rule?.available_hours_end?.slice(0,5)}/></label></>}
 {report && <><strong>{report.item||'Experiência'} · {report.status}</strong><small>Pedido {report.coupon_id}{report.used_at && ' · '+date(report.used_at)}</small><p>Relato de {date(report.created_at)} · {report.reason}</p>{open?<><label>Decisão<select name="decision" required defaultValue=""><option value="">Selecione</option><option value="confirmada">Confirmar recusa e regularizar uso</option><option value="improcedente">Considerar improcedente</option></select></label><label>Justificativa<textarea required minLength={3} maxLength={2000} name="resolution"/></label></>:<p>{report.resolution}</p>}</>}
 {open&&<button disabled={busy} className="justify-self-start rounded bg-neutral-900 px-4 py-2 text-white">{busy?'Salvando…':report?'Resolver ocorrência':'Salvar'}</button>}<span role="status">{message}</span>
 </form>
}
