window.__ModuleLoader__.load({
  id: '@local/dsh-context-preinject',
  factory(require) {
    const R = require('react'), h = R.createElement
    const id = 'dsh-context-preinject'
    const zh = {title:'上下文预注入',on:'启用预注入',active:'指定方案',auto:'自动匹配首个可用方案',save:'保存',reload:'重新读取',saved:'已保存',dirty:'未保存',busy:'处理中…',missing:'宿主配置不可用，请检查插件是否已加载。',conflict:'配置已变化或保存被拒绝。草稿已保留，请先导出，再重新读取。',readonly:'配置只读',add:'新增方案',plan:'编辑方案',name:'方案名称',enable:'启用方案',provider:'服务商 ID',model:'模型 ID',preset:'Agent 预设 ID',any:'不限',up:'上移',down:'下移',del:'删除',remove:'确认删除？',msg:'消息',user:'用户',assistant:'助手',role:'身份',content:'正文',append:'添加消息',load:'导入 JSON',export:'导出全部',single:'导出当前消息',replace:'将替换当前草稿并关闭总开关。继续？',discard:'放弃未保存的修改？',invalid:'配置格式错误，请检查方案名称、筛选条件和指定方案。',bad:'仅支持用户或助手，正文不能为空，每套最多 512 条。',limit:'文件不能超过 8 MiB',blank:'暂无方案',draft:'草稿已导入，尚未保存',at:'位置',prefix:'系统消息后',end:'对话末尾',system:'系统',depth:'深度(可选)',depthHint:'留空按位置；数字为深度：0 最末尾，1 最后一条之前',charName:'角色名 {{char}}',userName:'用户名 {{user}}',regexes:'发包前正则变换',regexHint:'只改发给模型的副本，不动会话记录；支持 /模式/flags 与 $1 分组引用',find:'正则',replace2:'替换为',placement:'作用对象',both:'两者',minDepth:'最小深度',addRule:'添加规则',pickModels:'选择模型',pickProviders:'选择服务商',catalogFail:'模型目录不可用，仍可手动输入',addCustom:'手动添加',selected:'已选',emptyIsAny:'不勾选为不限',customId:'输入自定义 ID 回车添加',notInCatalog:'不在目录中',closePicker:'收起'}
    const en2add={pickModels:'Pick models',pickProviders:'Pick providers',catalogFail:'Catalog unavailable; manual input still works',addCustom:'Add manually',selected:'selected',emptyIsAny:'Unchecked means any',customId:'Type a custom ID and press Enter',notInCatalog:'not in catalog',closePicker:'Collapse'}
    async function loadCatalog(ctx){
      const out={providers:[],models:new Map(),error:''}
      try{
        const [reg,decl]=await Promise.all([ctx['remote.llm'].listProviders(),ctx['remote.llm'].listConfigurableProviders()])
        if(reg?.ok&&Array.isArray(reg.value)){
          for(const p of reg.value)out.providers.push({id:p.id,name:p.name||p.id,active:true})
        }
        if(decl?.ok&&Array.isArray(decl.value)){
          for(const e of decl.value)if(!out.providers.some(x=>x.id===e.provider))out.providers.push({id:e.provider,name:e.displayName||e.provider,active:false})
        }
      }catch(e){out.error=String(e?.message||e)}
      try{
        const form=ctx.configForms.get('llm-pi-ai')
        const snap=form?.getSnapshot?.()
        const providers=snap?.value?.providers
        if(providers&&typeof providers==='object'){
          for(const [pid,cfg] of Object.entries(providers)){
            const list=[]
            for(const m of cfg?.models??[])if(m&&typeof m.id==='string')list.push(m.id)
            if(list.length)out.models.set(pid,[...new Set(list)].sort())
          }
        }
      }catch(e){if(!out.error)out.error=String(e?.message||e)}
      if(!out.providers.length&&!out.models.size&&!out.error)out.error='empty'
      return out
    }
    const en = {title:'Context preinject',on:'Enable preinjection',active:'Pinned plan',auto:'First matching plan',save:'Save',reload:'Reload',saved:'Saved',dirty:'Unsaved',busy:'Working…',missing:'Configuration unavailable. Check plugin activation.',conflict:'Configuration changed or save rejected. Export your draft before reloading.',readonly:'Read only',add:'New plan',plan:'Edit plan',name:'Plan name',enable:'Enable plan',provider:'Provider ID',model:'Model ID',preset:'Agent preset ID',any:'Any',up:'Move up',down:'Move down',del:'Delete',remove:'Delete?',msg:'Messages',user:'User',assistant:'Assistant',role:'Role',content:'Content',append:'Add message',load:'Import JSON',export:'Export all',single:'Export messages',replace:'Replace draft and turn off preinjection?',discard:'Discard unsaved changes?',invalid:'Check names, filters and pinned plan.',bad:'Use user or assistant with nonempty text. Maximum 512 messages per plan.',limit:'Maximum file size: 8 MiB',blank:'No plans',draft:'Imported, not saved',at:'Position',prefix:'After system',end:'End of chat',system:'System',depth:'Depth (optional)',depthHint:'Empty uses position; a number is depth: 0 very end, 1 before the last message',charName:'Character {{char}}',userName:'User {{user}}',regexes:'Outbound regex transforms',regexHint:'Rewrites only the copy sent to the model, never session history; /pattern/flags and $1 groups supported',find:'Pattern',replace2:'Replace with',placement:'Targets',both:'Both',minDepth:'Min depth',addRule:'Add rule'}
    Object.assign(en,en2add)
    function normalize(raw,t) {
      const fail = (key='invalid') => {throw Error(t(key))}
      if (!Array.isArray(raw?.plans)) fail()
      const names=new Set(), {enabled=false, active=''}=raw
      if(typeof enabled!=='boolean'||typeof active!=='string') fail()
      const depthOk=v=>v==null||(Number.isFinite(v)&&v>=0&&Number.isInteger(v))
      const plans=raw.plans.map(p=>{
        if(typeof p?.name!=='string'||!p.name.trim()||names.has(p.name)) fail()
        names.add(p.name)
        const {name,enabled=true,provider=[],model=[],preset='',char='',user='',messages=[],regexes=[]}=p
        if(typeof enabled!=='boolean'||[preset,char,user].some(x=>typeof x!=='string')) fail()
        const ids=v=>{
          if(Array.isArray(v))return v.filter(x=>typeof x==='string').map(x=>x.trim()).filter(Boolean)
          if(typeof v==='string')return v.split(',').map(x=>x.trim()).filter(Boolean)
          fail()
        }
        const providerList=ids(provider), modelList=ids(model)
        if([...providerList,...modelList].some(x=>!x)) fail()
        if(!Array.isArray(messages)||messages.length>512) fail('bad')
        if(!Array.isArray(regexes)||regexes.length>256) fail('bad')
        return {name,enabled,provider:providerList,model:modelList,preset,char,user,messages:messages.map((m,i)=>{
          if(!['user','assistant','system'].includes(m?.role)||typeof m.content!=='string'||!m.content.trim()||!Number.isFinite(m.order??0)||(m.at!=null&&!['prefix','end'].includes(m.at))||!depthOk(m.depth)) throw Error(`${name} · ${i+1}: ${t('bad')}`)
          return {role:m.role,content:m.content,order:m.order??0,at:m.at??'prefix',...(m.depth!=null?{depth:m.depth}:{})}
        }).sort((a,b)=>a.order-b.order),regexes:regexes.map((r,i)=>{
          if(typeof r?.find!=='string'||!r.find.trim()||!['user','assistant','both'].includes(r.placement??'both')||!depthOk(r.minDepth)) throw Error(`${name} · ${t('regexes')} ${i+1}: ${t('bad')}`)
          return {find:r.find,replace:typeof r.replace==='string'?r.replace:'',placement:r.placement??'both',minDepth:r.minDepth,enabled:r.enabled!==false}
        })}
      })
      if(active&&!names.has(active)) fail()
      return {enabled,active,plans}
    }
    function fromRules(obj){
      if(!Array.isArray(obj?.rules))return null
      const target=r=>r?.target==='system'?'prefix':r?.target==='last_user'?'end':null
      const rows=obj.rules.filter(r=>r?.enabled!==false)
      if(rows.some(r=>target(r)==null||typeof r?.content?.content!=='string'))throw Error(t('invalid'))
      return {plans:[{name:typeof obj.description==='string'&&obj.description.trim()?obj.description.trim():'Tavern',messages:rows.map((r,i)=>({role:r.content.role,content:r.content.content,order:i+1,at:target(r)}))}]}
    }
    function fromPreset(obj){
      if(!Array.isArray(obj?.prompts))return null
      const disabled=new Set((obj.prompt_order?.[0]?.order??[]).filter(o=>o?.enabled===false).map(o=>o.identifier))
      const messages=[]
      obj.prompts.forEach((p,i)=>{
        if(!p||p.marker||p.enabled===false||disabled.has(p.identifier)||typeof p.content!=='string'||!p.content.trim())return
        const role=['system','user','assistant'].includes(p.role)?p.role:'system'
        const m={role,content:p.content,order:(Number.isFinite(p.injection_order)?p.injection_order:100)*1000+i}
        if(p.injection_position===1)m.depth=Number.isInteger(p.injection_depth)&&p.injection_depth>=0?p.injection_depth:0
        else m.at='prefix'
        messages.push(m)
      })
      const regexes=[]
      for(const s of obj.extensions?.regex_scripts??[]){
        if(!s||s.disabled||s.promptOnly!==true||typeof s.findRegex!=='string'||!s.findRegex.trim())continue
        const targets=Array.isArray(s.placement)?s.placement:[]
        const placement=targets.includes(1)&&targets.includes(2)?'both':targets.includes(1)?'user':targets.includes(2)?'assistant':null
        if(!placement)continue
        const r={find:s.findRegex,replace:typeof s.replaceString==='string'?s.replaceString:'',placement,enabled:true}
        if(Number.isInteger(s.minDepth)&&s.minDepth>0)r.minDepth=s.minDepth
        regexes.push(r)
      }
      if(!messages.length&&!regexes.length)throw Error(t('invalid'))
      return {plans:[{name:'Tavern 预设',messages,regexes}]}
    }
    function parse(text,t){
      const obj=JSON.parse(text.replace(/^\uFEFF/,''))
      const raw=Array.isArray(obj?.plans)?obj:fromRules(obj)??fromPreset(obj)??{plans:[{name:'JSON',messages:Array.isArray(obj)?obj:obj?.messages}]}
      if(!Array.isArray(obj?.plans)&&!Array.isArray(raw.plans[0].messages))throw Error(t('invalid'))
      return {...normalize(raw,t),enabled:false}
    }
    function move(a,i,d){if(i+d>=0&&i+d<a.length)a.splice(i+d,0,...a.splice(i,1))}
    async function commit(form,raw,rev,t){
      const value=normalize(raw,t)
      if(rev==null||!await form.mutate(Object.entries(value).map(([field,value])=>({op:'set',path:[field],value})),rev))throw Error(t('conflict'))
      return value
    }
    const css=`.dpi{font:inherit;color:var(--dsw-alias-label-primary,inherit);min-width:0;overflow-wrap:anywhere}.dpi fieldset{padding:0;border:0;min-width:0;margin:0}.dpi .line{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:10px 0}.dpi label{display:flex;align-items:center;gap:6px;min-width:0}.dpi .field{flex:1 1 140px;align-items:stretch;flex-direction:column}.dpi :is(button,input:not([type=checkbox]),textarea,select){color:inherit;font:inherit;min-width:0;max-width:100%;border:1px solid color-mix(in srgb,currentColor 22%,transparent);background:transparent;border-radius:6px;padding:6px 9px;box-sizing:border-box}.dpi option{color:CanvasText;background:Canvas}.dpi button{cursor:pointer}.dpi button:hover:not(:disabled){background:color-mix(in srgb,currentColor 8%,transparent)}.dpi button:disabled{opacity:.45;cursor:default}.dpi textarea{width:100%;resize:vertical;line-height:1.5}.dpi .entry{border-top:1px solid color-mix(in srgb,currentColor 15%,transparent);padding-bottom:8px}.dpi [role=alert]{color:var(--dsw-alias-label-danger,#d65a46)}.dpi button.primary{background:var(--dsw-alias-label-primary,CanvasText);color:var(--dsw-alias-background-primary,Canvas)}.dpi button.primary:hover:not(:disabled){background:CanvasText;color:Canvas}`
    function apply(ctx){
      ctx.effect(()=>ctx.locale.register(id,{zh,en}))
      const t=ctx.locale.bind(id), form=ctx.configForms.get(id), mirror=ctx.configForms.describe()
      function Panel(){
        const [base,setBase]=R.useState(null),[draft,setDraft]=R.useState(null),[idx,pick]=R.useState(0),[busy,lock]=R.useState(false),[error,err]=R.useState(''),[note,notify]=R.useState(''),[cat,setCat]=R.useState(null),[openKey,setOpen]=R.useState('')
        const file=R.useRef(null), data=draft||base?.value, p=data?.plans[idx]
        const run=async fn=>{lock(true);err('');notify('');try{await fn()}catch(e){err(String(e.message||e))}finally{lock(false)}}
        const load=()=>run(async()=>{
          if(draft&&!window.confirm(t('discard')))return
          await mirror.load()
          const snap=form.getSnapshot(), status=mirror.getSnapshot()
          if(status.error||snap.status==='unavailable'||!snap.value||snap.revision==null)throw Error(status.error||t('missing'))
          setBase({value:normalize(snap.value,t),revision:snap.revision,writable:snap.writable});setDraft(null);pick(0)
        })
        R.useEffect(()=>{load()},[])
        R.useEffect(()=>{let dead=false;loadCatalog(ctx).then(c=>{if(!dead)setCat(c)}).catch(e=>{if(!dead)setCat({providers:[],models:new Map(),error:String(e?.message||e)})});return()=>{dead=true}},[])
        function change(fn){const next=structuredClone(data);fn(next,next.plans[idx]);setDraft(next);err('');notify('')}
        const save=()=>run(async()=>{
          const value=await commit(form,data,base.revision,t), snap=form.getSnapshot()
          setBase({value,revision:snap.revision,writable:snap.writable});setDraft(null);notify(t('saved'))
        })
        const download=single=>run(()=>{
          const v=normalize(data,t),out=single?{messages:v.plans[idx].messages.map(({role,content,at})=>at==='end'?{role,content,at}:{role,content})}:v
          const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(out,null,2)],{type:'application/json'}));a.download=single?'messages.json':'context-preinject.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
        })
        const upload=e=>{const f=e.target.files[0];e.target.value='';if(f)run(async()=>{
          if(f.size>8388608)throw Error(t('limit'))
          const value=parse(await f.text(),t)
          if(window.confirm(t('replace'))){setDraft(value);pick(0);notify(t('draft'))}
        })}
        const line=(...kids)=>h('div',{className:'line'},...kids)
        const btn=(k,fn,disabled=false,label=t(k))=>h('button',{type:'button',onClick:fn,disabled,title:t(k),'aria-label':t(k),className:k==='save'?'primary':''},label)
        const check=(k,v,fn)=>h('label',null,h('input',{type:'checkbox',checked:v,onChange:e=>fn(e.target.checked)}),t(k))
        const select=(k,v,items,fn)=>h('select',{value:v,'aria-label':t(k),onChange:e=>fn(e.target.value)},items.map(([value,label],i)=>h('option',{key:i,value},label)))
        const field=k=>h('label',{className:'field',key:k},t(k),h('input',{value:p[k],placeholder:k==='name'?'':t('any'),onChange:e=>change((d,q)=>{if(k==='name'&&d.active&&d.active===q.name)d.active=e.target.value;q[k]=e.target.value})}))
        const arrows=(i,n,fn)=>[btn('up',()=>fn(-1),!i,'↑'),btn('down',()=>fn(1),i>=n-1,'↓')]
        const reorder=(i,delta)=>change((d,q)=>{move(q.messages,i,delta);q.messages.forEach((m,j)=>m.order=j+1)})
        function modelOptions(){
          if(!cat)return []
          const rows=[]
          const allIds=new Set()
          for(const list of cat.models.values())for(const id of list)allIds.add(id)
          const sorted=[...allIds].sort()
          for(const id of sorted){
            const owners=[...cat.models.entries()].filter(([,l])=>l.includes(id)).map(([pid])=>pid)
            rows.push([id,`${id}${owners.length>1?` ·${owners.join('/')}`:owners.length?` ·${owners[0]}`:''}`])
          }
          return rows
        }
        function pickerRow(key,label,options){
          if(!p)return null
          const sel=new Set(Array.isArray(p[key])?p[key]:[])
          const known=new Set(options.map(([v])=>v))
          const unknown=[...sel].filter(x=>!known.has(x))
          const open=openKey===key
          const toggle=id=>change((d,q)=>{
            const arr=new Set(Array.isArray(q[key])?q[key]:[])
            if(arr.has(id))arr.delete(id);else arr.add(id)
            q[key]=[...arr]
          })
          const summary=sel.size?`${sel.size} ${t('selected')}`:t('emptyIsAny')
          return h('div',{className:'entry',key},line(
            h('span',{style:{minWidth:'90px'}},label),
            btn(open?'closePicker':'pickModels',()=>setOpen(open?'':key),false,`${open?t('closePicker'):(key==='model'?t('pickModels'):t('pickProviders'))} (${summary})`)
          ),
          open&&h('div',{style:{border:'1px solid color-mix(in srgb,currentColor 18%,transparent)',borderRadius:'6px',padding:'6px',maxHeight:'220px',overflowY:'auto',margin:'4px 0'}},
            cat?.error&&h('p',{role:'alert',style:{margin:'2px 0'}},t('catalogFail')),
            options.length?null:h('p',{style:{opacity:.6,margin:'2px 0'}},t('catalogFail')),
            options.map(([v,l])=>h('label',{key:v,style:{display:'flex',gap:'6px',padding:'2px 0',cursor:'pointer'}},
              h('input',{type:'checkbox',checked:sel.has(v),onChange:()=>toggle(v)}),
              h('span',{style:{overflowWrap:'anywhere'}},l))),
            unknown.map(v=>h('label',{key:'u'+v,style:{display:'flex',gap:'6px',padding:'2px 0',cursor:'pointer',opacity:.85}},
              h('input',{type:'checkbox',checked:true,onChange:()=>toggle(v)}),
              h('span',{style:{overflowWrap:'anywhere'}},`${v} (${t('notInCatalog')})`))),
            h('input',{style:{width:'100%',marginTop:'4px'},placeholder:t('customId'),onKeyDown:e=>{
              if(e.key!=='Enter')return
              const v=e.target.value.trim()
              if(!v)return
              e.target.value=''
              if(!sel.has(v))toggle(v)
            }})),
          sel.size>0&&line(h('span',{style:{opacity:.7,fontSize:'.92em',overflowWrap:'anywhere'}},[...sel].join(', '))))
        }
        return h('section',{className:'dpi'},h('style',null,css),h('h2',null,t('title')),
          h('fieldset',{disabled:busy},line(data&&check('on',data.enabled,v=>change(d=>d.enabled=v)),btn('save',save,!draft||!base?.writable),btn('reload',load),h('span',{role:'status'},busy?t('busy'):note||(draft?t('dirty'):''))),
          error&&h('p',{role:'alert'},error),base&&!base.writable&&h('p',null,t('readonly')),
          data&&h(R.Fragment,null,
          line(btn('load',()=>file.current.click()),h('input',{hidden:true,type:'file',accept:'.json,application/json',ref:file,onChange:upload}),btn('export',()=>download(false)),btn('single',()=>download(true),!p)),
          line(t('active'),select('active',data.active,[['',t('auto')],...data.plans.map(x=>[x.name,x.name])],v=>change(d=>d.active=v))),
          line(p?select('plan',idx,data.plans.map((x,i)=>[i,`${i+1}. ${x.name}`]),v=>pick(Number(v))):t('blank'),btn('add',()=>change(d=>{let i=d.plans.length+1;while(d.plans.some(x=>x.name===`${t('name')} ${i}`))i++;pick(d.plans.length);d.plans.push({name:`${t('name')} ${i}`,enabled:true,provider:[],model:[],preset:'',char:'',user:'',messages:[],regexes:[]})})),
          ...(p?arrows(idx,data.plans.length,delta=>change(d=>{move(d.plans,idx,delta);pick(idx+delta)})):[]),p&&btn('del',()=>{if(window.confirm(t('remove')))change(d=>{if(d.active===p.name)d.active='';d.plans.splice(idx,1);pick(Math.max(0,idx-1))})})),
          p&&h(R.Fragment,null,line(field('name'),check('enable',p.enabled,v=>change((d,q)=>q.enabled=v))),
          pickerRow('provider',t('provider'),(cat?.providers??[]).map(x=>[x.id,`${x.name}${x.active?'':' ·off'}`])),
          pickerRow('model',t('model'),modelOptions()),
          line(field('preset')),line(field('char'),field('user')),
          h('h3',null,`${t('msg')} · ${p.messages.length}/512`),p.messages.map((m,i)=>h('div',{className:'entry',key:i},line(String(i+1),select('role',m.role,['user','assistant','system'].map(x=>[x,t(x)]),v=>change((d,q)=>q.messages[i].role=v)),select('at',m.at??'prefix',['prefix','end'].map(x=>[x,t(x)]),v=>change((d,q)=>q.messages[i].at=v)),h('input',{style:{width:'64px'},type:'number',min:0,step:1,title:t('depthHint'),'aria-label':t('depth'),placeholder:t('depth'),value:m.depth??'',onChange:e=>change((d,q)=>{const v=e.target.value;if(v==='')delete q.messages[i].depth;else q.messages[i].depth=Math.max(0,Math.floor(Number(v)||0))})}),...arrows(i,p.messages.length,delta=>reorder(i,delta)),btn('del',()=>{if(!m.content||window.confirm(t('remove')))change((d,q)=>q.messages.splice(i,1))})),h('textarea',{'aria-label':`${t('content')} ${i+1}`,rows:3,value:m.content,onChange:e=>change((d,q)=>q.messages[i].content=e.target.value)}))),
          line(btn('append',()=>change((d,q)=>{q.messages.push({role:q.messages.at(-1)?.role==='user'?'assistant':'user',content:''});q.messages.forEach((m,i)=>m.order=i+1)}),p.messages.length>=512)),
          h('h3',{title:t('regexHint')},`${t('regexes')} · ${(p.regexes??[]).length}/256`),(p.regexes??[]).map((r,i)=>h('div',{className:'entry',key:i},line(String(i+1),check('enable',r.enabled!==false,v=>change((d,q)=>q.regexes[i].enabled=v)),select('placement',r.placement??'both',[['user',t('user')],['assistant',t('assistant')],['both',t('both')]],v=>change((d,q)=>q.regexes[i].placement=v)),h('input',{style:{width:'64px'},type:'number',min:0,step:1,'aria-label':t('minDepth'),placeholder:t('minDepth'),title:t('minDepth'),value:r.minDepth??'',onChange:e=>change((d,q)=>{const v=e.target.value;if(v==='')delete q.regexes[i].minDepth;else q.regexes[i].minDepth=Math.max(0,Math.floor(Number(v)||0))})}),btn('del',()=>{if(window.confirm(t('remove')))change((d,q)=>q.regexes.splice(i,1))})),h('input',{style:{width:'100%',fontFamily:'monospace'},'aria-label':`${t('find')} ${i+1}`,placeholder:t('find'),value:r.find,onChange:e=>change((d,q)=>q.regexes[i].find=e.target.value)}),h('input',{style:{width:'100%'},'aria-label':`${t('replace2')} ${i+1}`,placeholder:t('replace2'),value:r.replace??'',onChange:e=>change((d,q)=>q.regexes[i].replace=e.target.value)}))),
          line(btn('addRule',()=>change((d,q)=>{(q.regexes??=[]).push({find:'',replace:'',placement:'both',enabled:true})}),(p.regexes??[]).length>=256),btn('save',save,!draft||!base.writable)),error&&h('p',{role:'alert'},error)))))
      }
      ctx.slots.inject('settings.section',()=>ctx.slots.register({name:'settings.section',id,order:16,label:()=>t('title'),locale:id},Panel))
    }
    return {inject:['slots','locale','configForms','remote.llm'],apply,normalize,parse,move,commit}
  }
})
