Pod::Spec.new do |s|
  s.name = 'PsychotechniplusIQStore'
  s.version = '1.0.0'
  s.summary = 'Account-bound IQ non-consumables using verified Apple StoreKit 2 transactions'
  s.description = s.summary
  s.license = { :type => 'UNLICENSED' }
  s.author = 'Psychotechniplus'
  s.homepage = 'https://psychotechniplus.com'
  s.source = { :path => '.' }
  s.platforms = { :ios => '15.1' }
  s.swift_version = '5.9'
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'StoreKit'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = '**/*.swift'
end
