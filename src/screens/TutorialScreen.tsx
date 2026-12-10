import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import type { IconName } from '../components/ui';
import { setSetting } from '../db/database';
import type { ScreenProps } from '../navigation/types';
import { colors, space } from '../theme';

interface Slide {
  icon: IconName;
  color: string;
  title: string;
  text: string;
  steps?: string[];
}

// Linguagem simples, frases curtas, um assunto por página.
export const TUTORIAL: Slide[] = [
  {
    icon: 'cube',
    color: colors.primary,
    title: 'Bem-vindo ao Almox',
    text: 'Aqui você controla o estoque do almoxarifado pelo celular. Tudo fica guardado no aparelho e funciona mesmo sem internet.',
  },
  {
    icon: 'home',
    color: colors.primary,
    title: 'A tela Início',
    text: 'Cada botão grande faz uma tarefa. É só tocar no que você precisa fazer.',
    steps: ['Verde: chegou material', 'Vermelho: retirar material', 'Amarelo: ler código com a câmera', 'Para voltar, toque na seta no alto da tela'],
  },
  {
    icon: 'arrow-down-circle',
    color: colors.ok,
    title: 'Chegou material',
    text: 'Use quando um material entra no almoxarifado.',
    steps: ['Toque em "Chegou material"', 'Escolha o material ou toque no código de barras para ler', 'Digite a quantidade', 'Toque em "Registrar entrada"'],
  },
  {
    icon: 'arrow-up-circle',
    color: colors.danger,
    title: 'Retirar material',
    text: 'Use quando alguém leva material do almoxarifado.',
    steps: ['Toque em "Retirar material"', 'Escolha o material', 'Digite a quantidade e para onde vai', 'Toque em "Registrar saída"'],
  },
  {
    icon: 'scan',
    color: '#B76E00',
    title: 'Ler código',
    text: 'A câmera encontra o material pelo código de barras ou QR.',
    steps: ['Toque em "Ler código"', 'Na primeira vez, permita o uso da câmera', 'Aponte para o código, dentro do quadro amarelo', 'Lugar escuro? Toque em "Lanterna"', 'Sem código? Digite o número embaixo'],
  },
  {
    icon: 'clipboard',
    color: colors.info,
    title: 'Pedidos de material',
    text: 'Quando um setor pede material, o pedido fica registrado.',
    steps: ['Crie o pedido com os itens', 'O responsável toca em "Aprovar"', 'Ao entregar, toque em "Atender": o estoque baixa sozinho'],
  },
  {
    icon: 'checkbox',
    color: '#7A5C2E',
    title: 'Contar estoque',
    text: 'Para conferir se o que está na prateleira bate com o sistema.',
    steps: ['Toque em "Contar estoque" e escolha a rua', 'Conte e digite a quantidade de cada item', 'Se der diferença, aparece em vermelho', 'No fim, toque em "Finalizar": o estoque é corrigido'],
  },
  {
    icon: 'calendar',
    color: '#5B4B8A',
    title: 'Agenda de docas',
    text: 'Organiza a chegada e a saída de caminhões, sem dois na mesma doca.',
    steps: ['Toque em "Agendar"', 'Escolha a doca, o dia e um horário livre', 'Quando o caminhão chegar, toque em "Registrar chegada"', 'Ao terminar, toque em "Concluir"'],
  },
  {
    icon: 'warning',
    color: colors.danger,
    title: 'Avisos de estoque baixo',
    text: 'Quando um material fica abaixo do mínimo, aparece um aviso vermelho na tela Início. Toque nele para ver o que precisa comprar.',
  },
  {
    icon: 'checkmark-circle',
    color: colors.ok,
    title: 'Pronto!',
    text: 'Você pode ver este guia de novo quando quiser: toque em "Como usar o aplicativo" na tela Início.',
  },
];

export default function TutorialScreen({ navigation }: ScreenProps<'Tutorial'>) {
  const [i, setI] = useState(0);
  const s = TUTORIAL[i];
  const last = i === TUTORIAL.length - 1;
  const close = () => {
    setSetting('tutorial_done', '1');
    navigation.goBack();
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: space(4) }}>
        <Text style={{ fontSize: 17, color: colors.muted, fontWeight: '600' }}>
          Passo {i + 1} de {TUTORIAL.length}
        </Text>
        <Pressable onPress={close} hitSlop={12} accessibilityRole="button">
          <Text style={{ fontSize: 18, color: colors.primary, fontWeight: '700' }}>{last ? 'Fechar' : 'Pular'}</Text>
        </Pressable>
      </View>

      <View style={{ flexDirection: 'row', gap: 6, paddingHorizontal: space(4) }}>
        {TUTORIAL.map((_, k) => (
          <View key={k} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: k <= i ? colors.primary : colors.line }} />
        ))}
      </View>

      <ScrollView contentContainerStyle={{ padding: space(6), alignItems: 'center' }}>
        <View style={{ width: 130, height: 130, borderRadius: 65, backgroundColor: s.color, alignItems: 'center', justifyContent: 'center', marginTop: space(4) }}>
          <Ionicons name={s.icon} size={70} color="#fff" />
        </View>
        <Text style={{ fontSize: 30, fontWeight: '800', color: colors.ink, marginTop: space(6), textAlign: 'center' }}>{s.title}</Text>
        <Text style={{ fontSize: 21, lineHeight: 30, color: colors.ink, marginTop: space(3), textAlign: 'center' }}>{s.text}</Text>
        {s.steps && (
          <View style={{ alignSelf: 'stretch', marginTop: space(5) }}>
            {s.steps.map((st, k) => (
              <View key={k} style={{ flexDirection: 'row', alignItems: 'flex-start', marginBottom: space(3) }}>
                <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: s.color, alignItems: 'center', justifyContent: 'center', marginRight: space(3) }}>
                  <Text style={{ color: '#fff', fontSize: 19, fontWeight: '800' }}>{k + 1}</Text>
                </View>
                <Text style={{ flex: 1, fontSize: 20, lineHeight: 28, color: colors.ink, paddingTop: 4 }}>{st}</Text>
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      <View style={{ flexDirection: 'row', gap: space(3), padding: space(4) }}>
        {i > 0 && (
          <Pressable
            onPress={() => setI(i - 1)}
            accessibilityRole="button"
            style={{ flex: 1, minHeight: 60, borderRadius: 14, borderWidth: 2, borderColor: colors.primary, alignItems: 'center', justifyContent: 'center', flexDirection: 'row' }}
          >
            <Ionicons name="arrow-back" size={24} color={colors.primary} />
            <Text style={{ fontSize: 20, fontWeight: '800', color: colors.primary, marginLeft: 6 }}>Voltar</Text>
          </Pressable>
        )}
        <Pressable
          onPress={() => (last ? close() : setI(i + 1))}
          accessibilityRole="button"
          style={{ flex: 2, minHeight: 60, borderRadius: 14, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', flexDirection: 'row' }}
        >
          <Text style={{ fontSize: 20, fontWeight: '800', color: '#fff', marginRight: 6 }}>{last ? 'Começar a usar' : 'Próximo'}</Text>
          <Ionicons name={last ? 'checkmark' : 'arrow-forward'} size={24} color="#fff" />
        </Pressable>
      </View>
    </SafeAreaView>
  );
}
