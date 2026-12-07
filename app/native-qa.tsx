// Temporary verification branch only. Never merge into a release branch.
import React, {useEffect,useState} from 'react';

import {View,Settings} from 'react-native';
import {AttemptScreen} from './iq';
import {Text} from '../components/HebrewText';
import Home from './(tabs)/index';
import {advancedIQForms as iqForms} from '../data/iqAdvancedForms';
import {useUserStore} from '../store/userStore';
export default function NativeQA(){
 const screen=Settings.get('NativeQARoute'); const phase='run';
 const [ready,setReady]=useState(false);
 useEffect(()=>{useUserStore.setState({isLoaded:true,isAuthenticated:true,isGuest:true,userId:'native-qa-fixture',name:'משתמש לבדיקה',hasCompletedOnboarding:true,isPremium:false});setReady(true);},[]);
 if(!ready)return <View style={{flex:1,backgroundColor:'#101827',justifyContent:'center'}}><Text style={{color:'white'}}>QA fixture preparing</Text></View>;
 if(screen==='home')return <Home/>;
 const form=iqForms.find(f=>f.id===screen);
 return form?<AttemptScreen key={form.id} form={form} owner="native-qa-fixture" qaRun={phase==='run'} leave={()=>{}}/>:<View style={{flex:1,backgroundColor:'#101827',justifyContent:'center'}}><Text style={{color:'white'}}>QA form unavailable: {String(screen)}</Text></View>;
}