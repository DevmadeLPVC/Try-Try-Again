import React, { useMemo, useState } from 'react';
import { checkLocalAICompatibility, evaluateEntry, initializeLocalAI, MEDPATH_MODEL, type EntryType, type Evaluation } from './src/ai/localEvaluator';
import { SafeAreaView, ScrollView, View, Text, TextInput, Pressable, StyleSheet, StatusBar } from 'react-native';

type Tab = 'Home' | 'Reflect' | 'Statement' | 'Activities' | 'Readiness' | 'AI Coach';
const C = { bg:'#0B0B0D', panel:'#171719', panel2:'#242427', ink:'#F5F5F5', muted:'#A6A6AA', red:'#FF626B', softRed:'#FF8A91', lime:'#FF626B', purple:'#FF8A91', orange:'#FF8A91', line:'#38383D' };
const tabs: Tab[] = ['Home','Reflect','Statement','Activities','Readiness','AI Coach'];
const questions = [
  'What first motivated you to pursue this healthcare experience?',
  'Describe a specific interaction or moment that stayed with you. Avoid identifying patients.',
  'What did you learn about patients, care teams, or the healthcare system?',
  'How did this experience challenge an assumption or change your perspective?',
  'What does this experience reveal about why you want to become a physician?'
];
function Button({title,onPress,secondary=false}:{title:string;onPress:()=>void;secondary?:boolean}) { return <Pressable onPress={onPress} style={[s.button,secondary&&s.secondary]}><Text style={[s.buttonText,secondary&&{color:C.ink}]}>{title}</Text></Pressable> }
function Field({label,value,onChangeText,placeholder,multiline=false}:{label:string;value:string;onChangeText:(v:string)=>void;placeholder:string;multiline?:boolean}) { return <View style={{gap:7,marginBottom:14}}><Text style={s.label}>{label}</Text><TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor="#77777E" multiline={multiline} textAlignVertical={multiline?'top':'center'} style={[s.input,multiline&&{height:130,paddingTop:13}]} /></View> }
export default function App() {
  const [tab,setTab]=useState<Tab>('Home');
  const [reflection,setReflection]=useState<string[]>(['','','','','']);
  const [statement,setStatement]=useState('');
  const [activity,setActivity]=useState('');
  const [activityTitle,setActivityTitle]=useState('');
  const [isMeaningful,setIsMeaningful]=useState(false);
  const [meaningful,setMeaningful]=useState('');
  const [evaluation,setEvaluation]=useState(false);
  const [music,setMusic]=useState(false);
  const [aiType,setAiType]=useState<EntryType>('reflection');
  const [aiText,setAiText]=useState('');
  const [aiStatus,setAiStatus]=useState('Not initialized');
  const [aiProgress,setAiProgress]=useState('');
  const [aiBusy,setAiBusy]=useState(false);
  const [aiResult,setAiResult]=useState<Evaluation|null>(null);
  const [aiError,setAiError]=useState('');
  const [sectionFeedback,setSectionFeedback]=useState<Record<string,Evaluation[]>>({});
  const [submittingSection,setSubmittingSection]=useState<string|null>(null);
  const [submissionMessage,setSubmissionMessage]=useState('');
  const openCoach=(type:EntryType,text:string)=>{setAiType(type);setAiText(text);setAiResult(null);setAiError('');setTab('AI Coach');};
  const startAI=async()=>{setAiBusy(true);setAiError('');setAiStatus('Loading model');try{await initializeLocalAI(setAiProgress);setAiStatus('Ready');}catch(e){setAiError(e instanceof Error?e.message:String(e));setAiStatus('Unavailable');}finally{setAiBusy(false);}};
  const runEvaluation=async()=>{setAiBusy(true);setAiError('');setAiResult(null);try{const result=await evaluateEntry(aiType,aiText,aiType==='reflection'?'reflection-entry':aiType==='activity'?'activity-entry':'personal-statement',setAiProgress);setAiResult(result);setAiStatus('Ready');}catch(e){setAiError(e instanceof Error?e.message:String(e));}finally{setAiBusy(false);}};

  const submitSection=async(type:EntryType)=>{
    const key=type;
    const entries=type==='reflection'
      ? reflection.map((value,index)=>({id:'reflection-'+(index+1),text:value.trim()?'Prompt: '+questions[index]+'\\nResponse: '+value.trim():''})).filter(x=>x.text)
      : type==='personal_statement'
        ? [{id:'personal-statement',text:statement.trim()}].filter(x=>x.text)
        : [{id:'activity-'+(activityTitle.trim()||'entry'),text:('Experience: '+activityTitle+'\\nDescription: '+activity+(isMeaningful?'\\nMost Meaningful reflection: '+meaningful:'')).trim()}].filter(x=>x.text);
    if(!entries.length){setSubmissionMessage('Add some writing before saving and submitting.');return;}
    setSubmittingSection(key);setSubmissionMessage('Saving your work and preparing the local AI evaluator…');setAiError('');
    try{
      if(typeof localStorage!=='undefined'){
        const saved=type==='reflection'?reflection:type==='personal_statement'?statement:{activityTitle,activity,isMeaningful,meaningful};
        localStorage.setItem('medpath.submission.'+type+'.v1',JSON.stringify({savedAt:new Date().toISOString(),content:saved}));
      }
      await initializeLocalAI(setAiProgress);
      const results:Evaluation[]=[];
      for(const entry of entries){
        setSubmissionMessage('Evaluating '+(results.length+1)+' of '+entries.length+' '+type.replace('_',' ')+' entr'+(entries.length===1?'y':'ies')+'…');
        results.push(await evaluateEntry(type,entry.text,entry.id,setAiProgress));
      }
      setSectionFeedback(old=>({...old,[key]:results}));
      setAiStatus('Ready');
      setSubmissionMessage('Saved and evaluated '+results.length+' entr'+(results.length===1?'y':'ies')+'. Feedback is shown below.');
    }catch(e){
      setSubmissionMessage('Your work was saved, but the AI evaluation could not finish. Open AI Coach to check model status and retry.');
      setAiError(e instanceof Error?e.message:String(e));
    }finally{setSubmittingSection(null);}
  };
  const renderSectionFeedback=(key:string)=>sectionFeedback[key]?.map((result,index)=><View key={result.id} style={s.feedback}>
    <Text style={s.cardTitle}>{key==='reflection'?'REFLECTION '+(index+1)+' FEEDBACK':key==='personal_statement'?'PERSONAL STATEMENT FEEDBACK':'ACTIVITY FEEDBACK'} · {result.score}/100 · {result.letterGrade}</Text>
    {result.categories.map(cat=><View key={cat.name} style={{marginTop:7}}><Text style={s.label}>{cat.name}: {cat.score}/100</Text><Text style={s.mutedSmall}>{cat.feedback}</Text></View>)}
    <Text style={s.cardTitle}>STRENGTHS</Text>{result.strengths.map((x,i)=><Text key={i} style={s.mutedSmall}>• {x}</Text>)}
    <Text style={s.cardTitle}>AREAS TO IMPROVE</Text>{result.improvements.map((x,i)=><Text key={i} style={s.mutedSmall}>• {x}</Text>)}
    <Text style={s.cardTitle}>RECOMMENDATIONS</Text>{result.recommendations.map((x,i)=><Text key={i} style={s.mutedSmall}>• {x}</Text>)}
    <Text style={s.note}>Developmental writing feedback from the local model; revise and resubmit to receive an updated evaluation.</Text>
  </View>);
  const answered=reflection.filter(x=>x.trim().length>0).length;
  const statementPct=Math.min(100,Math.round(statement.length/5300*100));
  const readiness=useMemo(()=>Math.min(100,Math.round(25+answered*5+Math.min(statement.length/5300*20,20)+Math.min(activity.length/700*20,20))),[answered,statement,activity]);
  const updateReflection=(i:number,v:string)=>setReflection(old=>old.map((x,n)=>n===i?v:x));
  const header=(eyebrow:string,title:string,sub:string)=><View style={{marginBottom:20,gap:5}}><Text style={s.eyebrow}>{eyebrow.toUpperCase()}</Text><Text style={s.h1}>{title}</Text><Text style={s.muted}>{sub}</Text></View>;
  const progress=(label:string,value:number)=><View style={{gap:7,marginBottom:14}}><View style={s.row}><Text style={s.label}>{label}</Text><Text style={s.label}>{value}%</Text></View><View style={s.track}><View style={[s.fill,{width:`${value}%`}]} /></View></View>;
  return <SafeAreaView style={s.safe}><StatusBar barStyle="light-content"/><View style={s.top}><View><Text style={s.brand}>MED<Text style={{color:C.red}}>PATH</Text></Text><Text style={s.topSub}>YOUR MED SCHOOL JOURNEY</Text></View><View style={s.avatar}><Text style={{color:C.bg,fontWeight:'900'}}>MP</Text></View></View>
    <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      {tab==='Home'&&<>
        <View style={s.hero}><Text style={s.eyebrow}>YOUR NEXT CHAPTER STARTS HERE</Text><Text style={s.heroTitle}>Build your story.{ '\n'}Become the <Text style={{color:C.red}}>difference.</Text></Text><Text style={s.muted}>Turn the work you're doing today into a thoughtful, authentic medical school application.</Text><View style={s.heroBottom}><View><Text style={s.muted}>READINESS SNAPSHOT</Text><Text style={s.score}>{readiness}<Text style={s.scoreSmall}> / 100</Text></Text></View><View style={s.ring}><Text style={{fontSize:23}}>✦</Text><Text style={{fontSize:10,color:C.red,fontWeight:'800'}}>LEVEL 1</Text></View></View></View>
        <Text style={s.section}>YOUR WORKSPACE</Text>
        <View style={s.grid}><Pressable style={s.tile} onPress={()=>setTab('Reflect')}><Text style={s.tileIcon}>✳</Text><Text style={s.tileTitle}>Experience journal</Text><Text style={s.mutedSmall}>Find the meaning in your moments.</Text></Pressable><Pressable style={s.tile} onPress={()=>setTab('Statement')}><Text style={s.tileIcon}>✎</Text><Text style={s.tileTitle}>Personal statement</Text><Text style={s.mutedSmall}>Shape your why medicine story.</Text></Pressable><Pressable style={s.tile} onPress={()=>setTab('Activities')}><Text style={s.tileIcon}>▤</Text><Text style={s.tileTitle}>Activities lab</Text><Text style={s.mutedSmall}>Build stronger AMCAS entries.</Text></Pressable><Pressable style={s.tile} onPress={()=>setTab('Readiness')}><Text style={s.tileIcon}>✦</Text><Text style={s.tileTitle}>Readiness quest</Text><Text style={s.mutedSmall}>Track your preparation.</Text></Pressable></View>
        <View style={s.card}><View style={s.row}><Text style={s.cardTitle}>FOCUS MODE</Text><Text style={{color:C.red,fontWeight:'800'}}>♫ MUSIC</Text></View><Text style={s.muted}>Set the vibe while you work.</Text><View style={[s.row,{marginTop:12}]}><View style={{flex:1}}><Text style={s.tileTitle}>Hip-Hop radio</Text><Text style={s.mutedSmall}>Apple Music connection planned</Text></View><Button title={music?'Selected':'Choose'} onPress={()=>setMusic(!music)} secondary={!music}/></View>{music&&<Text style={s.note}>Music preference saved in this prototype. Apple Music playback requires MusicKit authorization and a connected Apple Music account.</Text>}</View>
      </>}
      {tab==='Reflect'&&<>{header('01 / EXPERIENCE JOURNAL','Every experience has a story.','Answer a few prompts to uncover what you learned, how you grew, and what you want to carry forward.')}
        <View style={s.card}><Text style={s.cardTitle}>CLINICAL EXPERIENCE REFLECTION</Text><Text style={s.mutedSmall}>Your responses: {answered}/5</Text>{questions.map((q,i)=><Field key={i} label={`${i+1}. ${q}`} value={reflection[i]} onChangeText={v=>updateReflection(i,v)} placeholder="Write in your own words..." multiline/>)}<Button title={submittingSection==='reflection'?'Saving & evaluating…':'Save & submit reflections'} onPress={()=>submitSection('reflection')}/>{submissionMessage!==''&&<Text style={s.note}>{submissionMessage}</Text>}{aiError!==''&&<Text style={s.note}>{aiError}</Text>}{renderSectionFeedback('reflection')}<View style={{height:10}}/><Button title="Review my reflections" onPress={()=>setTab('Statement')} secondary/></View><Text style={s.note}>Privacy reminder: never enter patient names, dates of birth, medical record numbers, or other identifying health information.</Text>
      </>}
      {tab==='Statement'&&<>{header('02 / PERSONAL STATEMENT','Tell them why medicine.','Draft your AMCAS Personal Comments Essay while keeping your voice and perspective at the center.')}
        <View style={s.card}><View style={s.row}><Text style={s.cardTitle}>PERSONAL COMMENTS ESSAY</Text><Text style={{color:statement.length>5300?C.softRed:C.red,fontWeight:'800'}}>{statement.length}/5,300</Text></View><TextInput multiline value={statement} onChangeText={setStatement} placeholder="Begin with a moment, question, or realization that reveals something meaningful about your path to medicine..." placeholderTextColor="#77777E" textAlignVertical="top" style={[s.input,{height:240,padding:14,marginTop:14}]}/>{progress('Character limit used',statementPct)}<Text style={s.note}>The AMCAS limit is 5,300 characters, including spaces. Feedback should help you clarify your motivations, reflection, narrative, and authentic voice—not manufacture experiences.</Text><Button title={submittingSection==='personal_statement'?'Saving & evaluating…':'Save & submit statement'} onPress={()=>submitSection('personal_statement')}/>{submissionMessage!==''&&<Text style={s.note}>{submissionMessage}</Text>}{aiError!==''&&<Text style={s.note}>{aiError}</Text>}{renderSectionFeedback('personal_statement')}</View>
      </>}
      {tab==='Activities'&&<>{header('03 / ACTIVITIES LAB','Make every entry count.','Draft AMCAS Work and Activities entries with the official character limits built in.')}
        <View style={s.card}><View style={s.row}><Text style={s.cardTitle}>NEW EXPERIENCE</Text><Text style={s.pill}>AMCAS FORMAT</Text></View><Field label="Experience name" value={activityTitle} onChangeText={setActivityTitle} placeholder="e.g. Emergency Department Volunteer"/><Field label="Experience description" value={activity} onChangeText={v=>{setActivity(v);setEvaluation(false)}} placeholder="Describe what you did, your contribution, and what you learned..." multiline/><View style={s.row}><Text style={s.mutedSmall}>Description character count</Text><Text style={{color:activity.length>700?C.softRed:C.red,fontWeight:'900'}}>{activity.length}/700</Text></View><View style={s.track}><View style={[s.fill,{width:`${Math.min(100,activity.length/700*100)}%`}]} /></View><Pressable onPress={()=>setIsMeaningful(!isMeaningful)} style={[s.row,{marginVertical:16}]}><Text style={s.label}>Mark as Most Meaningful</Text><Text style={{color:isMeaningful?C.red:C.muted,fontWeight:'900'}}>{isMeaningful?'✓ SELECTED':'＋ SELECT'}</Text></Pressable>{isMeaningful&&<Field label={`Most Meaningful reflection (${meaningful.length}/1,325)`} value={meaningful} onChangeText={setMeaningful} placeholder="Explain the impact, transformation, and personal growth..." multiline/>}<Button title={submittingSection==='activity'?'Saving & evaluating…':'Save & submit activity'} onPress={()=>submitSection('activity')}/>{submissionMessage!==''&&<Text style={s.note}>{submissionMessage}</Text>}{aiError!==''&&<Text style={s.note}>{aiError}</Text>}{renderSectionFeedback('activity')}</View><Text style={s.note}>2027 AMCAS reference: up to 15 experiences, 700 characters per description, and up to 3 Most Meaningful entries with an additional 1,325 characters each.</Text>
      </>}
      {tab==='AI Coach'&&<>{header('05 / LOCAL AI WRITING COACH','Feedback that helps you grow.','Qwen runs on your device through WebLLM. Your writing is evaluated locally and is not sent to an AI API.')}
        <View style={s.card}><Text style={s.cardTitle}>LOCAL MODEL STATUS</Text><Text style={s.muted}>Model: {MEDPATH_MODEL}</Text><Text style={s.muted}>Status: {aiStatus}</Text><Text style={s.mutedSmall}>{checkLocalAICompatibility().supported?'WebGPU detected on this browser.':'WebGPU is not detected. Use a supported, up-to-date browser and compatible GPU.'}</Text>{aiProgress!==''&&<Text style={s.note}>{aiProgress}</Text>}<Button title={aiBusy?'Please wait…':'Download / initialize Qwen locally'} onPress={startAI} secondary={aiStatus==='Ready'}/></View>
        <View style={s.card}><Text style={s.cardTitle}>ENTRY TO EVALUATE</Text><View style={s.row}>{(['reflection','personal_statement','activity'] as EntryType[]).map(t=><Pressable key={t} onPress={()=>{setAiType(t);setAiResult(null);}} style={[s.pill,aiType===t&&{backgroundColor:C.red}]}><Text style={{color:aiType===t?C.bg:C.red,fontSize:9,fontWeight:'900'}}>{t==='personal_statement'?'STATEMENT':t.toUpperCase()}</Text></Pressable>)}</View><TextInput multiline value={aiText} onChangeText={v=>{setAiText(v);setAiResult(null);}} placeholder="Paste or send a draft from one of your MEDPATH sections…" placeholderTextColor="#77777E" textAlignVertical="top" style={[s.input,{height:180,padding:14,marginTop:14}]}/><Button title={aiBusy?'Evaluating…':'Evaluate with local Qwen'} onPress={runEvaluation}/>{aiError!==''&&<Text style={[s.note,{color:C.softRed}]}>{aiError}</Text>}{aiResult&&<View style={s.feedback}><Text style={s.cardTitle}>EVALUATION · {aiResult.score}/100 · {aiResult.letterGrade}</Text>{aiResult.categories.map(cat=><View key={cat.name} style={{marginTop:8}}><Text style={s.label}>{cat.name}: {cat.score}/100</Text><Text style={s.mutedSmall}>{cat.feedback}</Text></View>)}<Text style={s.cardTitle}>STRENGTHS</Text>{aiResult.strengths.map((x,i)=><Text key={i} style={s.mutedSmall}>• {x}</Text>)}<Text style={s.cardTitle}>AREAS TO IMPROVE</Text>{aiResult.improvements.map((x,i)=><Text key={i} style={s.mutedSmall}>• {x}</Text>)}<Text style={s.cardTitle}>RECOMMENDATIONS</Text>{aiResult.recommendations.map((x,i)=><Text key={i} style={s.mutedSmall}>• {x}</Text>)}<Text style={s.cardTitle}>FOLLOW-UP QUESTIONS</Text>{aiResult.followUpQuestions.map((x,i)=><Text key={i} style={s.mutedSmall}>• {x}</Text>)}<Text style={s.note}>This is developmental feedback from a small local model, not an admissions decision or a substitute for human review.</Text></View>}</View>
      </>}
      {tab==='Readiness'&&<>{header('04 / READINESS QUEST','Progress, not perfection.','A preparation dashboard—not an admissions prediction. Your profile will become more complete as you add verified information.')}
        <View style={s.card}><Text style={s.eyebrow}>YOUR DEVELOPMENT SCORE</Text><View style={s.scoreRow}><Text style={s.bigScore}>{readiness}</Text><Text style={s.muted}>/ 100 · prototype score</Text></View>{progress('Reflection activity',answered/5*100)}{progress('Personal statement drafting',statementPct)}{progress('Activities drafting',Math.min(100,activity.length/700*100))}<Text style={s.note}>This early score reflects only activity inside this prototype. It does not assess GPA, MCAT, clinical exposure quality, service, research, letters, school fit, or likelihood of admission.</Text></View>
        <View style={s.card}><Text style={s.cardTitle}>YOUR NEXT QUESTS</Text>{[['Complete 5 guided reflections',answered>=5],['Start your personal statement',statement.length>0],['Draft your first AMCAS activity',activity.length>0]].map(([t,done],i)=><View key={i} style={[s.row,{paddingVertical:10,borderBottomWidth:i===2?0:1,borderColor:C.line}]}><Text style={{color:done?C.red:C.muted,fontSize:18}}>{done?'✓':'○'}</Text><Text style={s.label}>{t as string}</Text></View>)}</View>
      </>}
    </ScrollView>
    <View style={s.nav}>{tabs.map(t=><Pressable key={t} onPress={()=>{setTab(t);setEvaluation(false)}} style={s.navItem}><Text style={[s.navIcon,tab===t&&{color:C.red}]}>{({Home:'⌂',Reflect:'✳',Statement:'✎',Activities:'▤',Readiness:'✦','AI Coach':'AI'} as any)[t]}</Text><Text style={[s.navText,tab===t&&{color:C.red}]}>{t==='Readiness'?'Ready':t}</Text></Pressable>)}</View>
  </SafeAreaView>;
}
const s=StyleSheet.create({safe:{flex:1,backgroundColor:C.bg},top:{paddingHorizontal:20,paddingTop:10,paddingBottom:14,flexDirection:'row',justifyContent:'space-between',alignItems:'center'},brand:{color:C.ink,fontSize:22,fontWeight:'900',letterSpacing:1.5},topSub:{color:C.muted,fontSize:8,letterSpacing:1.7,marginTop:2},avatar:{width:34,height:34,borderRadius:12,backgroundColor:C.red,alignItems:'center',justifyContent:'center'},content:{padding:18,paddingBottom:30},hero:{backgroundColor:C.panel,borderRadius:26,padding:22,marginBottom:24,borderWidth:1,borderColor:C.line,gap:12},eyebrow:{color:C.red,fontSize:10,fontWeight:'900',letterSpacing:1.5},heroTitle:{color:C.ink,fontSize:34,fontWeight:'900',lineHeight:39},muted:{color:C.muted,fontSize:13,lineHeight:19},mutedSmall:{color:C.muted,fontSize:11,lineHeight:16},heroBottom:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginTop:12,paddingTop:16,borderTopWidth:1,borderColor:C.line},score:{color:C.red,fontSize:38,fontWeight:'900'},scoreSmall:{fontSize:14,color:C.muted},ring:{width:70,height:70,borderRadius:35,borderWidth:5,borderColor:C.red,alignItems:'center',justifyContent:'center'},section:{color:C.muted,fontWeight:'900',fontSize:11,letterSpacing:1.5,marginBottom:12},grid:{flexDirection:'row',flexWrap:'wrap',gap:12,marginBottom:18},tile:{width:'47%',backgroundColor:C.panel,borderRadius:20,padding:16,minHeight:135,borderWidth:1,borderColor:C.line},tileIcon:{fontSize:26,color:C.red,marginBottom:12},tileTitle:{color:C.ink,fontSize:14,fontWeight:'800',marginBottom:5},card:{backgroundColor:C.panel,borderRadius:22,padding:18,borderWidth:1,borderColor:C.line,marginBottom:14},row:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:10},cardTitle:{color:C.ink,fontSize:12,fontWeight:'900',letterSpacing:1},button:{backgroundColor:C.red,paddingVertical:13,paddingHorizontal:16,borderRadius:14,alignItems:'center',justifyContent:'center'},secondary:{backgroundColor:C.panel2,borderWidth:1,borderColor:C.line},buttonText:{color:C.bg,fontWeight:'900',fontSize:12},note:{color:C.muted,fontSize:11,lineHeight:17,marginTop:12},h1:{color:C.ink,fontSize:29,fontWeight:'900',lineHeight:34},label:{color:C.ink,fontSize:12,fontWeight:'700',lineHeight:17},input:{backgroundColor:C.panel2,borderRadius:13,borderWidth:1,borderColor:C.line,color:C.ink,paddingHorizontal:13,paddingVertical:11,fontSize:13,minHeight:46},track:{height:7,backgroundColor:C.panel2,borderRadius:8,overflow:'hidden',marginTop:7,marginBottom:12},fill:{height:7,backgroundColor:C.red,borderRadius:8},pill:{color:C.red,fontSize:9,fontWeight:'900',backgroundColor:'#3A2023',padding:7,borderRadius:8},feedback:{marginTop:14,padding:14,backgroundColor:C.panel2,borderRadius:14,gap:8},scoreRow:{flexDirection:'row',alignItems:'baseline',gap:8,marginVertical:10},bigScore:{color:C.red,fontSize:56,fontWeight:'900'},nav:{flexDirection:'row',justifyContent:'space-around',backgroundColor:C.panel,paddingTop:10,paddingBottom:12,borderTopWidth:1,borderColor:C.line},navItem:{alignItems:'center',gap:3,minWidth:54},navIcon:{color:C.muted,fontSize:20},navText:{color:C.muted,fontSize:9,fontWeight:'700'}});
