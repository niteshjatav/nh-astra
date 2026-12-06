
const home=document.getElementById('home');
const chat=document.getElementById('chat');
const composer=document.getElementById('composer');
const messages=document.getElementById('messages');
function openChat(){home.style.display='none';document.getElementById('agentScreen').style.display='none';chat.style.display='block';composer.style.display='flex';}
function goHome(){home.style.display='block';chat.style.display='none';composer.style.display='none';document.getElementById('agentScreen').style.display='none';closeSide();}
function newChat(){messages.innerHTML='<div class="msg bot">Namaste! Main NH ASTRA hoon. 👋<br>Nayi chat shuru karte hain.</div>';openChat();closeSide();}
function toggleSide(){document.getElementById('sidebar').classList.toggle('open');document.getElementById('overlay').classList.toggle('show');}
function closeSide(){document.getElementById('sidebar').classList.remove('open');document.getElementById('overlay').classList.remove('show');}
function toolInfo(name){closeSide();const t=document.getElementById('toast');t.textContent=name+' — Is feature ka backend hum agle steps mein banayenge.';t.style.display='block';setTimeout(()=>t.style.display='none',2600);}

async function handleFileTool(text){
  const toolIntent =
    /\b(file|files|folder|folders|directory|package\.json|server\.js|agents|project files|project structure)\b/i.test(text);

  if(!toolIntent) return null;

  const response = await fetch('/api/tool-agent/run', {
    method: 'POST',
    headers: {'Content-Type':'application/json'},
    body: JSON.stringify({message:text})
  });

  const data = await response.json();
  if(!response.ok) throw new Error(data.error || 'AI Tool Agent failed');

  return data.reply || 'Tool Agent se response nahi mila.';
}

async function sendMessage(){
const input=document.getElementById('message');
const text=input.value.trim();if(!text)return;
openChat();
const userMsg=document.createElement('div');userMsg.className='msg user';userMsg.textContent=text;messages.appendChild(userMsg);input.value='';
const botMsg=document.createElement('div');botMsg.className='msg bot';botMsg.textContent='NH ASTRA soch raha hai...';messages.appendChild(botMsg);
chat.scrollTop=chat.scrollHeight;
try{
const fileToolReply = await handleFileTool(text);
if(fileToolReply !== null){
  botMsg.textContent = fileToolReply;
  chat.scrollTop = chat.scrollHeight;
  return;
}
const response=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:text,search:!!window.webSearch})});
const data=await response.json();
if(!response.ok)throw new Error(data.error||'API error');
botMsg.textContent=(data.reply||'Koi jawab nahi mila.').replaceAll('**','');speak(botMsg.textContent);
}catch(error){botMsg.textContent='Error: '+error.message;}
chat.scrollTop=chat.scrollHeight;
}

let voiceOn=true;
function fallbackSpeak(t){
if(!voiceOn||!window.speechSynthesis)return;
speechSynthesis.cancel();
const u=new SpeechSynthesisUtterance(t);const vs=speechSynthesis.getVoices();const v=vs.find(x=>/hi/i.test(x.lang)&&/female|google/i.test(x.name))||vs.find(x=>/hi/i.test(x.lang))||vs.find(x=>/en-IN/i.test(x.lang));if(v){u.voice=v;u.lang=v.lang;}u.rate=0.95;u.pitch=1.15;
u.onend=function(){if(window.handsFree)startListening();};speechSynthesis.speak(u);
}
function startListening(){
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
if(!SR){alert('Is browser me voice support nahi hai');return;}
const r=new SR();
r.lang='hi-IN';
r.onresult=function(e){
document.getElementById('message').value=e.results[0][0].transcript;
sendMessage();
};
r.start();
}
const mic=document.createElement('button');
mic.textContent='🎤';
mic.style.cssText='width:47px;height:47px;border-radius:50%;background:#252033;border:1px solid #413653;font-size:20px;color:white';
mic.onclick=startListening;
composer.insertBefore(mic,composer.lastElementChild);
const photoInput=document.createElement('input');
photoInput.type='file';
photoInput.accept='image/jpeg,image/png,image/webp';
photoInput.style.display='none';
composer.appendChild(photoInput);

const photoBtn=document.createElement('button');
photoBtn.id='astraPhotoBtn';
photoBtn.textContent='📷';
photoBtn.title='Upload photo';
photoBtn.style.cssText='width:47px;height:47px;border-radius:50%;background:#252033;border:1px solid #413653;font-size:20px;color:white;';
photoBtn.onclick=()=>photoInput.click();
composer.insertBefore(photoBtn,mic);

photoInput.addEventListener('change',function(){
  const file=this.files[0];
  if(!file)return;

  if(!['image/jpeg','image/png','image/webp'].includes(file.type)){
    alert('Please select JPG, PNG or WEBP image.');
    this.value='';
    return;
  }

  if(file.size>7.5*1024*1024){
    alert('Image too large. Please select an image under 7.5 MB.');
    this.value='';
    return;
  }

  const reader=new FileReader();
  reader.onload=async()=>{
    const imageData=reader.result;
    const input=document.getElementById('message');
    const question=input.value.trim()||'Is photo ko dhyan se read karo aur samjhao.';
    input.value='';

    const userMsg=document.createElement('div');
    userMsg.className='msg user';
    userMsg.textContent='📷 '+file.name;
    messages.appendChild(userMsg);

    const botMsg=document.createElement('div');
    botMsg.className='msg bot';
    botMsg.textContent='ASTRA photo ko samajh raha hai...';
    messages.appendChild(botMsg);
    chat.scrollTop=chat.scrollHeight;

    try{
      const response=await fetch('/api/vision',{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({imageData,prompt:question})
      });
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||'Vision API error');
      botMsg.textContent=data.reply||'Image response empty.';
      speak(botMsg.textContent);
    }catch(error){
      botMsg.textContent='Photo error: '+error.message;
    }
    chat.scrollTop=chat.scrollHeight;
  };
  reader.onerror=()=>alert('Photo read nahi ho payi.');
  reader.readAsDataURL(file);
  this.value='';
});


window.handsFree=false;
const hf=document.createElement('button');
hf.textContent='🔁';
hf.style.cssText='width:47px;height:47px;border-radius:50%;background:#252033;border:1px solid #413653;font-size:20px;color:white';
hf.onclick=function(){
window.handsFree=!window.handsFree;
hf.style.background=window.handsFree?'#7551a5':'#252033';
if(window.handsFree)startListening();
};
composer.insertBefore(hf,mic);
if('serviceWorker' in navigator){navigator.serviceWorker.register('/sw.js');}

let astraAudio=null;
function speak(t){
if(!voiceOn)return;
try{if(astraAudio)astraAudio.pause();}catch(e){}
fetch('/api/tts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:t})})
.then(function(r){if(!r.ok)throw new Error('tts');return r.blob();})
.then(function(b){
astraAudio=new Audio(URL.createObjectURL(b));
astraAudio.onended=function(){if(window.handsFree)startListening();};
return astraAudio.play();
})
.catch(function(){fallbackSpeak(t);});
}

window.webSearch=false;
const ws=document.createElement('button');
ws.textContent='🌐';
ws.style.cssText='width:47px;height:47px;border-radius:50%;background:#252033;border:1px solid #413653;font-size:20px;color:white';
ws.onclick=function(){
window.webSearch=!window.webSearch;
ws.style.background=window.webSearch?'#7551a5':'#252033';
};
composer.insertBefore(ws,composer.lastElementChild);

(function(){
const input=document.getElementById('message');
const find=function(t){return Array.from(composer.querySelectorAll('button')).find(function(b){return b.textContent.indexOf(t)>-1;});};
const cam=find('📷'),hfb=find('🔁'),mic2=find('🎤'),web=find('🌐');
const send=composer.querySelector('.send')||find('➤');
if(!input||!send||!mic2){return;}
mic2.style.cssText='';
const pill=document.createElement('div');pill.id='pill';
const plus=document.createElement('button');plus.id='plusbtn';plus.textContent='+';
const menu=document.createElement('div');menu.id='plusMenu';
function item(icon,label,fn){
const b=document.createElement('button');
b.innerHTML='<span>'+icon+'</span><span>'+label+'</span>';
b.onclick=function(){fn();menu.style.display='none';refresh();};
menu.appendChild(b);return b;}
const iCam=item('📷','Camera / Photo',function(){if(cam)cam.click();});
const iWeb=item('🌐','Web search',function(){if(web)web.click();});
const iHf=item('🔁','Hands-free voice',function(){if(hfb)hfb.click();});
function refresh(){
iWeb.style.background=window.webSearch?'#7551a5':'transparent';
iHf.style.background=window.handsFree?'#7551a5':'transparent';}
plus.onclick=function(e){e.stopPropagation();refresh();menu.style.display=menu.style.display==='block'?'none':'block';};
document.addEventListener('click',function(e){if(!menu.contains(e.target))menu.style.display='none';});
pill.appendChild(plus);pill.appendChild(input);pill.appendChild(mic2);pill.appendChild(send);
composer.appendChild(pill);composer.appendChild(menu);
[cam,hfb,web].forEach(function(b){if(b)b.style.display='none';});
})();

function openAgent(){
  home.style.display="none";
  chat.style.display="none";
  composer.style.display="none";
  document.getElementById("agentScreen").style.display="block";
  closeSide();
  loadAgentTasks();
}

async function planAgent(){
  const input=document.getElementById("agentTask");
  const result=document.getElementById("agentResult");
  const task=input.value.trim();
  if(!task){alert("Pehle apna task likho.");return;}

  result.textContent="ASTRA plan bana raha hai...";
  try{
    const response=await fetch("/api/agent",{
      method:"POST",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({task})
    });
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||"Planner error");

    const plan=data.plan;
    if(!plan||!Array.isArray(plan.steps)||!plan.steps.length)
      throw new Error("Valid plan nahi mila.");

    window.astraCurrentPlan=plan;
    result.innerHTML="";
    const heading=document.createElement("h3");
    heading.textContent=plan.goal||"Your plan";
    result.appendChild(heading);

    if(plan.needs_clarification){
      const q=document.createElement("p");
      q.textContent=plan.question||"More details required.";
      result.appendChild(q);
      return;
    }

    plan.steps.forEach(step=>{
      const row=document.createElement("div");
      row.style.cssText="background:#252033;padding:12px;margin:9px 0;border-radius:12px";
      row.textContent=(step.step||"")+" . "+step.action+
        (step.requires_permission?" 🔒 Permission required":"");
      result.appendChild(row);
    });

    const save=document.createElement("button");
    save.textContent="Save Plan";
    save.style.cssText="width:100%;padding:14px;background:#b68aff;color:#241431;border-radius:12px;font-weight:bold;margin-top:12px";
    save.onclick=saveAgentPlan;
    result.appendChild(save);
  }catch(error){
    result.textContent="Error: "+error.message;
  }
}

async function saveAgentPlan(){
  const plan=window.astraCurrentPlan;
  if(!plan)return;
  try{
    const response=await fetch("/api/agent-tasks/tasks",{
      method:"POST",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({goal:plan.goal,steps:plan.steps})
    });
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||"Save failed");
    document.getElementById("agentResult").textContent="Plan successfully saved!";
    window.astraCurrentPlan=null;
    loadAgentTasks();
  }catch(error){
    alert("Save error: "+error.message);
  }
}

async function loadAgentTasks(){
  const box=document.getElementById("agentTasks");
  box.textContent="Loading tasks...";
  try{
    const response=await fetch("/api/agent-tasks/tasks");
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||"Loading failed");
    box.innerHTML="";
    const title=document.createElement("h3");
    title.textContent="Saved Tasks";
    box.appendChild(title);

    if(!data.tasks.length){
      const empty=document.createElement("p");
      empty.textContent="Abhi koi saved task nahi hai.";
      box.appendChild(empty);
      return;
    }

    data.tasks.forEach(task=>{
      const card=document.createElement("div");
      card.style.cssText="background:#252033;padding:14px;margin:12px 0;border-radius:14px";
      const name=document.createElement("b");
      name.textContent=task.goal;
      card.appendChild(name);

      const progress=document.createElement("p");
      progress.textContent="Progress: "+task.progress+"%";
      card.appendChild(progress);

      task.steps.forEach(step=>{
        const line=document.createElement("div");
        line.style.cssText="padding:8px 0;border-top:1px solid #413653";
        line.textContent=step.step+". "+step.action+" — "+step.status;
        card.appendChild(line);

        const execute=document.createElement("button");
        execute.textContent="▶ Execute Step";
        execute.style.cssText="padding:7px 10px;margin:5px 5px 5px 0;background:#285c68;border-radius:9px";
        execute.onclick=()=>executeAgentStep(task.id,step.step,execute);
        card.appendChild(execute);

        const approval=document.createElement("small");
        approval.textContent=step.status==="completed"?"✅ Approved":"⏳ Awaiting AI result approval";
        card.appendChild(approval);
      });

      const del=document.createElement("button");
      del.textContent="Delete Task";
      del.style.cssText="padding:9px 12px;background:#713b50;border-radius:9px;margin-top:10px";
      del.onclick=()=>deleteAgentTask(task.id);
      card.appendChild(del);
      box.appendChild(card);
    });
  }catch(error){
    box.textContent="Task loading error: "+error.message;
  }
}


async function executeAgentStep(taskId,stepNumber,button){
  const resultBox=document.getElementById("agentResult");
  button.disabled=true;
  button.textContent="Generating...";
  resultBox.textContent="ASTRA is generating the result. Please wait...";
  try{
    const response=await fetch("/api/agent-executions/execute",{
      method:"POST",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({taskId,stepNumber})
    });
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||"Execution failed");

    resultBox.replaceChildren();
    const heading=document.createElement("h3");
    heading.textContent="✅ AI Result — Step "+data.execution.stepNumber;
    resultBox.appendChild(heading);

    const output=document.createElement("pre");
    output.textContent=data.execution.result;
    output.style.cssText="white-space:pre-wrap;overflow-wrap:anywhere;background:#252033;color:white;padding:14px;border-radius:12px;font-family:inherit;line-height:1.5";
    resultBox.appendChild(output);
    loadAgentHistory();
  }catch(error){
    resultBox.textContent="Execution error: "+error.message;
  }finally{
    button.disabled=false;
    button.textContent="▶ Execute Step";
  }
}

async function reviewAgentExecution(item,decision,button){
  if(!confirm(decision==="approve"?"Is AI result ko approve karna hai?":"Is AI result ko reject karna hai?"))return;
  button.disabled=true;
  try{
    const response=await fetch("/api/agent-tasks/tasks/"+encodeURIComponent(item.taskId)+"/steps/"+item.stepNumber+"/approval",{
      method:"PATCH",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({executionId:item.id,decision})
    });
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||"Review failed");
    alert(decision==="approve"?"AI result approved!":"AI result rejected.");
    await loadAgentTasks();
    await loadAgentHistory();
  }catch(error){
    alert(error.message);
    button.disabled=false;
  }
}

async function loadAgentHistory(){
  const box=document.getElementById("agentHistory");
  box.textContent="Loading execution history...";
  try{
    const response=await fetch("/api/agent-executions/history");
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||"History loading failed");
    box.replaceChildren();

    const heading=document.createElement("h3");
    heading.textContent="📚 Execution History";
    box.appendChild(heading);

    if(!data.executions.length){
      const empty=document.createElement("p");
      empty.textContent="Abhi koi execution history nahi hai.";
      box.appendChild(empty);
      return;
    }

    [...data.executions].reverse().forEach(item=>{
      const card=document.createElement("div");
      card.style.cssText="background:#252033;padding:12px;margin:10px 0;border-radius:12px";
      const title=document.createElement("b");
      title.textContent="Step "+item.stepNumber+" — "+item.action;
      card.appendChild(title);

      const status=document.createElement("p");
      status.textContent="Status: "+(item.status||"generated");
      card.appendChild(status);

      const output=document.createElement("pre");
      output.textContent=item.result;
      output.style.cssText="white-space:pre-wrap;overflow-wrap:anywhere;color:white;font-family:inherit;line-height:1.5";
      card.appendChild(output);

      if(item.status==="generated" || item.status==="rejected"){
        const approve=document.createElement("button");
        approve.textContent="✅ Approve";
        approve.style.cssText="padding:8px 12px;margin:5px;background:#285c45;border-radius:9px";
        approve.onclick=()=>reviewAgentExecution(item,"approve",approve);
        card.appendChild(approve);

        const reject=document.createElement("button");
        reject.textContent="❌ Reject";
        reject.style.cssText="padding:8px 12px;margin:5px;background:#713b50;border-radius:9px";
        reject.onclick=()=>reviewAgentExecution(item,"reject",reject);
        card.appendChild(reject);
      }

      box.appendChild(card);
    });
  }catch(error){
    box.textContent="History error: "+error.message;
  }
}

async function updateAgentStep(id,step){
  try{
    const response=await fetch("/api/agent-tasks/tasks/"+encodeURIComponent(id)+"/steps/"+step,{
      method:"PATCH",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({status:"completed"})
    });
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||"Update failed");
    loadAgentTasks();
  }catch(error){alert(error.message);}
}

async function deleteAgentTask(id){
  if(!confirm("Is task ko delete karna hai?"))return;
  try{
    const response=await fetch("/api/agent-tasks/tasks/"+encodeURIComponent(id),{
      method:"DELETE"
    });
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||"Delete failed");
    loadAgentTasks();
  }catch(error){alert(error.message);}
}

