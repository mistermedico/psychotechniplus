// Verification-only first route from iOS NSUserDefaults launch arguments.
import {Redirect} from 'expo-router';
import {Settings,View} from 'react-native';
import {useUserStore} from '../store/userStore';
export default function Index(){
 const loaded=useUserStore(s=>s.isLoaded);
 if(!loaded)return <View/>;
 const route=Settings.get('NativeQARoute');
 if(route==='home')return <Redirect href="/(tabs)"/>;
 if(route==='iq')return <Redirect href="/iq"/>;
 if(['logic','sequences','spatial'].includes(route))return <Redirect href={'/native-qa' as any}/>;
 return <Redirect href="/landing"/>;
}
